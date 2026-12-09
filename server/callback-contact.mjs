import { createCipheriv,createDecipheriv,hkdfSync,randomBytes } from 'node:crypto';
import {webOwner} from './followups.mjs';
import {store} from './store.mjs';

const key=()=>{
  const secret=process.env.PRAMAAN_CALLBACK_KEY || process.env.PRAMAAN_TRACKING_PIN_KEY;
  if (!secret) throw Object.assign(Error('Callback requests are unavailable.'),{status:503});
  return hkdfSync('sha256',secret,'pramaan-v1','resident-callback-encryption',32);
};
export function mobileNumber(value){
  if(typeof value!=='string'||value.length>30)return null;
  const number=value.trim().replace(/[०-९۰-۹٠-٩]/gu,d=>String(d.charCodeAt(0)-(d>='०'?0x966:d>='۰'?0x6f0:0x660)))
    .replace(/[\s()-]/g,'').match(/^(?:(?:\+?91)|0)?([6-9]\d{9})$/)?.[1];
  return number&&!/^(\d)\1{9}$/.test(number)?'+91'+number:null;
}
// Telephony can supply an Indian fixed line as caller ID as well as a mobile.
export function callerNumber(raw) {
  if (typeof raw!=='string' || raw.length>30) return null;
  const value=raw.trim().replace(/[\s()-]/g,'');
  const digits=value.match(/^(?:(?:\+?91)|0)?([1-9]\d{9})$/)?.[1];
  return digits && !/^(\d)\1{9}$/.test(digits)?'+91'+digits:null;
}
export function sealMobile(raw,id,source){
  const number=source==='inbound'?callerNumber(raw):mobileNumber(raw);
  if(!number) throw Object.assign(Error('Enter a valid Indian mobile number.'),{status:400});
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),nonce);
  cipher.setAAD(Buffer.from(id));
  const encrypted=Buffer.concat([cipher.update(number,'utf8'),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64');
}
export function openMobile(value,id){
  const bytes=Buffer.from(value,'base64');
  const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8');
}
export async function saveCallback(session,reference,phone){
  return store.transaction(async tx=>{
    const {rows:[row]}=await tx.query(`SELECT c.id,c.data FROM pramaan_complaints c
      LEFT JOIN pramaan_voice_receipts v ON v.complaint_id=c.id
      WHERE (c.id=$1 OR v.reference=$1) AND c.data->>'owner'=$2 FOR UPDATE OF c`,[reference,webOwner('web:'+session)]);
    if(!row)throw Object.assign(Error('Use the filing session or verify your tracking PIN.'),{status:403});
    if(phone===null)delete row.data.callback;
    else row.data.callback={encrypted:sealMobile(phone,row.id),source:'web',consentedAt:new Date().toISOString()};
    await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1',[row.id,JSON.stringify(row.data)]);
    return {saved:phone!==null};
  });
}
