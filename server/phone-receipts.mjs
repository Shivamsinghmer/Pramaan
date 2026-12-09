import {createHmac} from 'node:crypto';
import {mobileNumber} from './callback-contact.mjs';
import {store} from './store.mjs';

function phoneTag(number) {
  const normalized=mobileNumber(number);
  if (!normalized) return null;
  const secret=process.env.PRAMAAN_CALLBACK_KEY || process.env.PRAMAAN_TRACKING_PIN_KEY;
  return createHmac('sha256',secret).update('telegram-receipt-link:v1:'+normalized).digest('hex');
}

export async function subscribePhone(tx,number,contact) {
  const tag=phoneTag(number);
  if (!tag) return false;
  const {rows}=await tx.query(`INSERT INTO pramaan_phone_subscriptions VALUES ($1,$2)
    ON CONFLICT DO NOTHING RETURNING phone_tag`,[tag,contact]);
  return rows.length>0 || (await tx.query('SELECT 1 FROM pramaan_phone_subscriptions WHERE phone_tag=$1 AND contact=$2',[tag,contact])).rows.length>0;
}

export async function unsubscribePhone(tx,contact) {
  await tx.query('DELETE FROM pramaan_phone_subscriptions WHERE contact=$1',[contact]);
  await tx.query(`UPDATE pramaan_complaints SET data=data-'contact'-'autoTelegram'
    WHERE data->>'contact'=$1 AND data->>'autoTelegram'='true'`,[contact]);
}

export async function enqueuePhoneReceipt(tx,record,reference,number) {
  const tag=phoneTag(number);
  if (!tag || record.sensitive || record.demo) return;
  const {rows:[sub]}=await tx.query('SELECT contact FROM pramaan_phone_subscriptions WHERE phone_tag=$1 FOR SHARE',[tag]);
  if (!sub) return;
  await tx.query("UPDATE pramaan_complaints SET data=data || jsonb_build_object('contact',$2::text,'autoTelegram',true) WHERE id=$1",[record.id,sub.contact]);
  await tx.query('INSERT INTO pramaan_pending_phone_receipts(reference,phone_tag) VALUES ($1,$2)',[reference,tag]);
}

export async function deliverPhoneReceipts(send,reference=null,now=Date.now()) {
  const {rows}=await store.query(`SELECT reference FROM pramaan_pending_phone_receipts WHERE retry_after<=$1
    AND ($2::text IS NULL OR reference=$2) ORDER BY retry_after,reference LIMIT 10`,[now,reference]);
  for (const row of rows) {
    await store.transaction(async tx=>{
      const {rows:[job]}=await tx.query(`SELECT s.contact,p.reference,c.data->>'status' AS status
        FROM pramaan_pending_phone_receipts p JOIN pramaan_phone_subscriptions s USING (phone_tag)
        JOIN pramaan_voice_receipts v USING(reference) JOIN pramaan_complaints c ON c.id=v.complaint_id
        WHERE p.reference=$1 AND p.retry_after<=$2 AND c.data->>'contact'=s.contact
        FOR UPDATE OF p SKIP LOCKED`,[row.reference,now]);
      if (!job) return;
      try {
        await send(job.contact,{text:'आपकी शिकायत दर्ज है। शिकायत नंबर '+job.reference+'\nस्थिति / Status: '+job.status+
          '\nअपडेट के लिए नीचे दिए लिंक पर अपना ट्रैकिंग पिन डालें।',webTracking:true});
      } catch {
        await tx.query('UPDATE pramaan_pending_phone_receipts SET retry_after=$2 WHERE reference=$1',[row.reference,now+300000]);
        return;
      }
      await tx.query('DELETE FROM pramaan_pending_phone_receipts WHERE reference=$1',[row.reference]);
    });
  }
}
