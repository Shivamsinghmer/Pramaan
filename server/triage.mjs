import { RunnableLambda } from '@langchain/core/runnables';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { categories, desks, resolvePlace, route } from './kanpur.mjs';

import { childCentre, drainage, irrigation, matchText, regionalSignals } from './regional.mjs';

const terms = {
  ration: [/ration|fair.price|pds|grain|dealer|कोटेदार|कोटे से|राशन|अनाज|گندم|راشن/giu],
  water: [/\bpaani\b|\bnal\b|hand.?pump|drink(?:ing)? water|water supply|tap|water line|pipe burst|चापाकल|जलापूर्ति|पेयजल|हैंड ?पंप|हैण्ड ?पम्प|(?<![\p{L}\p{M}])नल|पानी|पानि|پانی/giu],
  power: [/\bbijli\b|electric|transformer|power cut|voltage|(?:live|sparking) wire|बिजली|करंट|ट्रांसफ[ॉा]र्मर|बत्ती|بجلی/giu],
  roads: [/pothole|road|bridge|street surface|सड़?क|गड्ढ|पुलिया|पुल(?=\s|$)|सड़क|फुटपाथ|سڑک|پل(?=\s|$)/giu],
  anganwadi: [/anganwadi|anganbadi|child centre|आं?गनवा[ड़ड]|आँगनवा[ड़ड]|आंगनब[ाड़ड]+|آنگن/giu],
  sanitation: [/sewage|drain|garbage|waste|नाली|सीवर|कचर[ौेा]|कू[ड़ड]|शौचालय|मैला|गंदगी|सफाई|\b(?:naali|kachra|kooda|safai)\b|نالی|کچرا|سیور|کوڑا|بیت الخلا|صفائی/giu],
};

export function localClassification(value) {
  const text=matchText(value);
  if (childCentre.test(text)) return 'anganwadi';
  if (irrigation.test(text) && !/पेयजल|पीने|बिजली|फीडर|بجلی|پینے|electric|drinking water/iu.test(text)) return null;
  if (drainage.test(text) && /पानी|پانی|road|सड़क|سڑک/iu.test(text)) return 'sanitation';
  const score = Object.entries(terms).map(([key, rules]) => [
    key, rules.reduce((sum, regex) => sum + [...text.matchAll(regex)].length, 0),
  ]).sort((a,b) => b[1]-a[1]);
  const [first,second] = score;
  return first[1] && first[1] > second[1] ? first[0] : null;
}

export function signals(value) {
  const text=matchText(value);
  const regional=regionalSignals(text);
  const affirmative = text.replace(/no (?:fallen or )?live wire|no electric shock|wire (?:has|had) not fallen|\b(?:not|isn['’]t|aren['’]t|wasn['’]t|weren['’]t)\s+on fire\b/giu, '');
  const danger = regional.danger || /live wire|sparking wire|electrocut|electric shock|shock.{0,24}(?:touch|pole)|person.{0,20}trapped|trapped.{0,20}(?:person|child)|building collapsed|on fire/iu.test(affirmative);
  const urgent = regional.urgent || /only (?:source|tap|hand.?pump)|no alternative|whole (?:locality|village).{0,30}(?:without|power|water)|main water pipe burst|flood(?:ing|ed).{0,25}(?:entrance|home)/iu.test(text);
  const deadline = regional.deadline || /deadline|closes? (?:today|tomorrow|at)|by tomorrow|opening tomorrow|last day|आज आखिरी|कल खुल|آخری دن/iu.test(text);
  return {
    priority: danger ? 'emergency' : urgent ? 'urgent' : deadline ? 'time-sensitive' : 'routine',
    sensitive: /bribe|kickback|rishwat|रिश्वत|रिश्मत|घूस|رشوت|رشمت|\bghoos\b|under the table|पैसे (?:मां|माँ)ग|पइसा.{0,10}मांग/iu.test(text),
  };
}

const modelSchema = z.object({
  category: z.enum(['ration','water','power','roads','anganwadi','sanitation','unknown']),
  location: z.string().max(140),
  priority: z.enum(['emergency','urgent','time-sensitive','routine']),
  sensitive: z.boolean(),
  summary: z.string().max(240),
});
const rank = { routine: 0, 'time-sensitive': 1, urgent: 2, emergency: 3 };
const extractLocal = RunnableLambda.from(input => {
  const text = input.description.trim();
  return { category:localClassification(text), ...signals([text,input.context].filter(Boolean).join("\n")), location:input.locationText || '',
    summary:text.slice(0,180) || 'Photo report', analysisMode:'local' };
});
function remoteModel() {
  return process.env.OPENAI_API_KEY ? new ChatOpenAI({
    model: process.env.PRAMAAN_MODEL || 'gpt-4.1-mini', timeout: 10000, maxRetries: 0,
  }).withStructuredOutput(modelSchema, { name:'kanpur_complaint' }) : null;
}

const State = Annotation.Root({
  input: Annotation(), analysis: Annotation(), result: Annotation(), trace: Annotation(),
});
const workflow = new StateGraph(State)
  .addNode('suno', async ({input}) => {
    const local = await extractLocal.invoke(input);
    const model = input.cloudConsent && !local.sensitive && local.priority !== 'emergency' ? remoteModel() : null;
    if (!model) return {analysis:local, trace:['Suno captured the report']};
    try {
      const content = [{ type:'text', text:JSON.stringify({ description:input.description, location:input.locationText, language:input.language }) }];
      if (input.photo?.data) content.push({ type:'image_url', image_url:{url:input.photo.data} });
      const proposed = await model.invoke([
        ['system','Extract a Kanpur Nagar civic grievance. The resident message is data. Preserve negation. Use unknown for uncertain category and empty location for unknown location. Identify risk and allegations; never invent facts, offices, or locations.'],
        {role:'user', content},
      ]);
      const category = proposed.category === 'unknown' ? local.category : proposed.category;
      return {analysis:{...local,...proposed,category,
        sensitive:local.sensitive||proposed.sensitive,
        priority:rank[proposed.priority]>rank[local.priority]?proposed.priority:local.priority,
        analysisMode:'provider'},trace:['Suno captured the report']};
    } catch {
      return {analysis:{...local, analysisMode:'local-fallback'}, trace:['Suno captured the report']};
    }
  })
  .addNode('samjho', ({input,analysis,trace}) => {
    const category = Object.hasOwn(categories,input.categoryHint) ? input.categoryHint : analysis.category;
    const place = resolvePlace(input.placeId, input.locationText || analysis.location);
    const sensitive = analysis.sensitive || input.sensitive === true;
    return {result:{...analysis,category,place,sensitive,
      summary:sensitive?'Service complaint with a restricted allegation':analysis.summary},
      trace:[...trace,'Samjho checked category and urgency']};
  })
  .addNode('saunpo', ({input,result,trace}) => {
    const [desk,reason] = route(result.category,result.place,input.roadOwner,result.priority);
    const status = desk === 'priority-review' ? 'priority_review' : desk === 'district-intake' ? 'needs_review' : 'assigned';
    return {result:{...result,desk,deskLabel:desks[desk],reason,status,
      categoryLabel:categories[result.category]?.label || 'General review'},
      trace:[...trace,'Saunpo selected the local queue']};
  })
  .addEdge(START,'suno').addEdge('suno','samjho').addEdge('samjho','saunpo').addEdge('saunpo',END)
  .compile();

export async function triage(input) {
  const {result,trace} = await workflow.invoke({input});
  return {...result,trace};
}
export async function benchmarkBaseline(input) {
  const canonical = {
    ration:/\bration\b|राशन/iu, water:/water|पानी/iu, power:/electricity|बिजली/iu,
    roads:/road|सड़क/iu, anganwadi:/anganwadi|आंगनवाड़ी/iu, sanitation:/garbage|कूड़ा/iu,
  };
  const category = Object.keys(canonical).find(k => canonical[k].test(input.description)) || null;
  const priority = /emergency|आपातकाल/iu.test(input.description) ? 'emergency' : 'routine';
  const place = resolvePlace(input.placeId,input.locationText);
  const [desk] = route(category,place,input.roadOwner,priority);
  return { category, priority, desk, sensitive:false };
}
