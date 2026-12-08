import {regionalMessage} from './regional-messages.mjs';
import {webOwner} from './followups.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { savedTurn } from './complaints.mjs';
import { store } from './store.mjs';
import { dateLabel, estimate } from './followups.mjs';

export const telegramReceiptCommand = /^\/(?:start|link)(?:@\w+)?\s+receipt_([a-z\d_-]{32})$/i;

function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueTelegramReceipt(session, reference, mode='primary') {
  return store.transaction(async tx => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pramaan:session:${session}`]);
    const { rows: [row] } = await tx.query('SELECT data FROM pramaan_sessions WHERE id = $1', [session]);
    const grant = row?.data?.telegramReceipt;
    const now = Date.now();
    if (mode==='status') {
      const voice=!reference.startsWith('PRM-');
      if (voice && (grant?.reference!==reference || grant.expiresAt<=now)) return null;
      const {rows:[item]}=await tx.query(`SELECT c.data ? 'contact' AS linked,c.data ? 'copyContact' AS secondary
        FROM pramaan_complaints c LEFT JOIN pramaan_voice_receipts v ON c.id=v.complaint_id
        WHERE (c.id=$1 OR v.reference=$1) AND c.data->>'owner'=$2`,[reference,webOwner(session)]);
      return item || null;
    }
    if (!['primary','copy','remove'].includes(mode)) return null;
    if(reference.startsWith('PRM-')){
      if(mode!=='primary') return null;
      const {rows:[owner]}=await tx.query("SELECT id FROM pramaan_complaints WHERE id=$1 AND data->>'owner'=$2",[reference,webOwner(session)]);
      if(!owner)return null;
      const token=randomBytes(24).toString('base64url');
      await tx.query('DELETE FROM pramaan_web_receipt_links WHERE expires_at <= $1',[now]);
      await tx.query(`INSERT INTO pramaan_web_receipt_links VALUES ($1,$2,$3,$4)
        ON CONFLICT (session_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,reference=EXCLUDED.reference,expires_at=EXCLUDED.expires_at`,
        [session,digest(token),reference,now+600000]);
      return 'receipt_'+token;
    }
    if (grant?.reference !== reference || grant.expiresAt <= now) return null;
    if (mode!=='primary') {
      // Only a recent PIN verification on the current owner's device can manage a copy.
      if (mode==='remove') {
        await tx.query('DELETE FROM pramaan_telegram_receipt_links WHERE reference=$1 AND session_id=$2',[reference,session]);
      }
      const {rows:[owner]}=await tx.query(`SELECT c.id,c.data FROM pramaan_complaints c
        JOIN pramaan_voice_receipts v ON v.complaint_id=c.id
        WHERE v.reference=$1 AND c.data->>'owner'=$2 FOR UPDATE OF c`,[reference,webOwner(session)]);
      if (!owner?.data.contact) return null;
      if (mode==='remove') {
        await tx.query("UPDATE pramaan_complaints SET data=data-'copyContact'-'copyFailed' WHERE id=$1",[owner.id]);
        return {removed:true};
      }
      if (owner.data.copyContact) return null;
    }

    const token = randomBytes(24).toString('base64url');
    await tx.query('DELETE FROM pramaan_telegram_receipt_links WHERE expires_at <= $1', [now]);
    await tx.query(`INSERT INTO pramaan_telegram_receipt_links (session_id, token_hash, reference, expires_at)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (session_id) DO UPDATE SET token_hash = EXCLUDED.token_hash,
        reference = EXCLUDED.reference, expires_at = EXCLUDED.expires_at`,
    [session, digest(mode==='copy'?'copy:'+token:token), reference, grant.expiresAt]);
    return `receipt_${token}`;
  });
}

export async function redeemTelegramReceipt(session, updateId, token, hindi) {
  return store.transaction(async tx => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pramaan:session:${session}`]);
    const existing = await savedTurn(session, updateId, tx);
    if (existing) return existing;
    const now = Date.now();
    const { rows: [receipt] } = await tx.query(`DELETE FROM pramaan_telegram_receipt_links
      WHERE token_hash IN ($1,$3) AND expires_at > $2 RETURNING reference,session_id,token_hash`,
      [digest(token), now, digest('copy:'+token)]);
    if (receipt?.token_hash === digest('copy:'+token)) {
      const {rows:[linked]}=await tx.query(`UPDATE pramaan_complaints c
        SET data=c.data || jsonb_build_object('copyContact',$1::text)
        FROM pramaan_voice_receipts v WHERE v.complaint_id=c.id AND v.reference=$2
          AND c.data->>'owner'=$3 AND c.data->>'contact'<>$1 AND c.data->>'copyContact' IS NULL
        RETURNING c.data->>'hindi' AS hindi`,[session,receipt.reference,webOwner(receipt.session_id)]);
      const reply={text:linked ? receipt.reference+'\n'+(hindi || linked.hindi==='true'
        ? 'इस चैट में केवल सूचनाएँ मिलेंगी। जवाब मूल चैट से दें।'
        : 'Updates only. Reply in the original chat or on the website.')
        : (hindi?'दूसरी चैट नहीं जुड़ी। मूल चैट जाँचें।':'Could not add this chat. Check the original link and use a different account.')};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,updateId,JSON.stringify(reply),now]);
      return reply;
    }
    if (!receipt) {
      const {rows:[web]}=await tx.query('DELETE FROM pramaan_web_receipt_links WHERE token_hash=$1 AND expires_at>$2 RETURNING reference,session_id',[digest(token),now]);
      if(web){
        const {rows:[linked]}=await tx.query(`UPDATE pramaan_complaints SET data=data || jsonb_build_object('contact',$1::text)
          WHERE id=$2 AND data->>'owner'=$3 AND (data->>'contact' IS NULL OR data->>'contact'=$1) RETURNING data`,
          [session,web.reference,webOwner(web.session_id)]);
        if(linked){
          const reply={text:(regionalMessage(linked.data.language,'saved')||(hindi||linked.data.hindi?'आपकी शिकायत दर्ज है। स्थिति के लिए यह नंबर रखें।':'Your complaint is registered. Use this reference to track it.'))+'\n'+web.reference,webTracking:true};
          await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,updateId,JSON.stringify(reply),now]);
          return reply;
        }
      }
    }
    let record;
    if (receipt) {
      // Older voice filings predate the language flag. Preserve Hindi even on English Telegram clients.
      const { rows: [row] } = await tx.query(`UPDATE pramaan_complaints c
        SET data=c.data || jsonb_build_object('contact',$1::text,'hindi',
          $2::boolean OR COALESCE((c.data->>'hindi')::boolean, c.data->>'description' ~ '[ऀ-ॿ]', false))
        FROM pramaan_voice_receipts v WHERE v.complaint_id=c.id AND v.reference=$3
          AND (c.data->>'contact' IS NULL OR c.data->>'contact'=$1) RETURNING c.data`,
      [session, hindi, receipt.reference]);
      record = row?.data;
      if (record) hindi = record.hindi;
    }
    if (receipt && !record) {
      const denied={text:hindi ? 'यह शिकायत पहले से किसी अन्य टेलीग्राम चैट से जुड़ी है।' :
        'This complaint is already linked to another Telegram chat.'};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,updateId,JSON.stringify(denied),now]);
      return denied;
    }
    const reply = record ? {
      text: hindi
        ? `आपकी शिकायत प्रमाण में दर्ज है।\nशिकायत नंबर: ${receipt.reference}\nस्थिति देखने के लिए नीचे दिए लिंक पर अपना ट्रैकिंग पिन डालें।`
        : `Your complaint is registered with Pramaan.\nTracking number: ${receipt.reference}\nUse your tracking PIN on the status page below.`,
      webTracking: true,
    } : {
      text: hindi
        ? 'यह रसीद लिंक समाप्त हो गया है या इस्तेमाल हो चुका है। प्रमाण वेबसाइट पर शिकायत की स्थिति देखकर नया लिंक बनाएँ।'
        : 'This receipt link has expired or was already used. Check your complaint on Pramaan to create a fresh link.',
      webTracking: true,
    };
    if (record && estimate(record)) reply.text += '\n' + (hindi ? 'अनुमानित समाधान' : 'Estimated completion') + ' · ' + dateLabel(estimate(record),hindi?'hi':'en');
    await tx.query('INSERT INTO pramaan_replies VALUES ($1, $2, $3, $4)', [session, updateId, JSON.stringify(reply), now]);
    return reply;
  });
}
