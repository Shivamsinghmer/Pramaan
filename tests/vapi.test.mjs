import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {serveApi} from '../server/api.mjs';

test('Vapi only forwards authenticated inbound calls for the configured number to the fixed Sarvam line',async()=>{
  const phoneNumberId=randomUUID(), secret=randomUUID();
  const target='sip:+12025550123@15.206.201.21:5060';
  const call={type:'inboundPhoneCall',phoneNumberId};
  async function request(data=call,token=secret,extra={}) {
    return serveApi(new Request('https://example.org/api/integrations/vapi/inbound',{
      method:'POST',headers:{authorization:'Bearer '+token},
      body:JSON.stringify({message:{type:'assistant-request',call:data,...extra}}),
    }));
  }
  process.env.VAPI_PHONE_NUMBER_ID=phoneNumberId;
  process.env.VAPI_INBOUND_SECRET=secret;
  process.env.SARVAM_INBOUND_SIP_URI='sip:+12025550123@invalid.example:5060';
  assert.equal((await request()).status,503);
  process.env.SARVAM_INBOUND_SIP_URI=target;
  assert.equal((await request(call,'wrong')).status,401);
  assert.equal((await request({...call,phoneNumberId:randomUUID()})).status,403);
  assert.equal((await request({...call,type:'outboundPhoneCall'})).status,403);
  assert.equal((await request(call,secret,{phoneNumber:{id:randomUUID()}})).status,403);
  assert.deepEqual(await (await request(call,secret,{type:'status-update'})).json(),{});
  const ok=await request(call,secret,{destination:{type:'number',number:'+12025550124'}});
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{destination:{type:'sip',sipUri:target,message:''}});
});
