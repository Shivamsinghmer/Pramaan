import test from 'node:test';
import assert from 'node:assert/strict';
import {editDraft} from '../server/interview.mjs';
import {nextTelegramTurn} from '../server/telegram-flow.mjs';
import {signals,localClassification} from '../server/triage.mjs';

const draft={step:'review',language:'hi',description:'गली में गड्ढा है',locationText:'दबौली',site:'दुर्गा मंदिर',when:'तीन दिन से',impact:'खेलने में दिक्कत',photo:true};
test('Telegram correction preserves the draft and requires fresh review',async()=>{
  const send=(state,msg)=>nextTelegramTurn(state,msg,{});
  const edit=await send(draft,'/edit');
  assert.ok(edit.reply.choices.includes('असर'));
  const selected=await send(edit.state,'असर');
  const stale=await send(selected.state,'/submit');
  assert.equal(stale.state.step,'correct');
  const updated=await send(stale.state,'गली में चलना मुश्किल है');
  assert.equal(updated.state.step,'review');
  for (const k of Object.keys(draft)) assert.equal(updated.state[k],k==='impact'?'गली में चलना मुश्किल है':draft[k]);
  assert.match(updated.reply.text,/दुर्गा मंदिर/);
});
test('edits change one field, ambiguous answers and back preserve the original',()=>{
  const edit=editDraft(draft,'edit',{begin:true}).state;
  assert.deepEqual(editDraft(edit,'पता नहीं').state,edit);
  assert.deepEqual(editDraft(edit,'विवरण पर लौटें').state,draft);
  for(const [label,key] of [['Issue','description'],['जगह','locationText'],['पास का स्थान','site'],['وقت','when'],['असर','impact']]){
    const chosen=editDraft(edit,label).state;
    assert.deepEqual(editDraft(chosen,'changed detail').state,{...draft,[key]:'changed detail'});
  }
});
test('pole with hanging wires or garbled speech and reported deaths raises an emergency',()=>{
  for(const text of ['हमारे मोहल्ले में खंबे में सारे लाल लटक रहे हैं जिसकी वजह से पिछले कुछ दिनों में दो जानवरों की मृत्यु हो गई है','खम्भे से तार लटक रहे हैं']){
    assert.equal(signals(text).priority,'emergency');
    assert.equal(localClassification(text),'power');
  }
  assert.notEqual(signals('खम्भे का नंबर मिट गया है, करंट नहीं है।').priority,'emergency');
});
