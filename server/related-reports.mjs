// Suggestions for staff only. Resident receipts and verification stay independent.
const incidents = [
  ['Dry handpump', /hand[ -]?pump|हैंडपंप|हैंडपम्प|हैण्डपम्प/iu, /dry|no water|without water|stopped supplying|सूखि? (?:गओ|गया)|पानी.{0,24}(?:नहीं|बंद)/iu],
  ['Water supply interrupted', /water|पानी/iu, /no water|without water|supply.{0,16}(?:stopped|cut)|पानी.{0,24}(?:नहीं आ|बंद)/iu],
  ['Contaminated water', /(?:dirty|contaminated) water|(?:गंदा|दूषित) पानी/iu],
  ['Pothole', /\bpotholes?\b|गड्ढ/iu],
  ['Blocked drain', /(?:blocked|clogged) drain|drain.{0,12}(?:blocked|clogged)|नाल[ीा].{0,12}(?:जाम|बंद)/iu],
  ['Uncollected waste', /(?:garbage|waste).{0,28}(?:uncollected|not collected|not been collected)|कूड़ा.{0,18}नहीं उठ/iu],
  ['Power outage', /power (?:cut|outage)|no electricity|बिजली.{0,16}(?:नहीं आ|गई|बंद)/iu],
];
const words = text => String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const genericPlaces = new Set(['unknown','not sure','skip','none','पता नहीं','kanpur','kanpur nagar','कानपुर','कानपुर नगर','pending location review']);
function landmark(record) {
  // An interview can skip the landmark question when the resident already gave one.
  const inline=record.locationText?.match(/\b(?:near|beside|opposite|behind|outside|next to)\s+[^,.;!?\n]{3,100}/iu)?.[0];
  const normalized=words(record.details?.site || inline).join(' ');
  return normalized.replace(/^(?:near |beside |next to )?(?:the )?/u,'').trim();
}
export function relatedReports(rows, now=Date.now()) {
  const groups=new Map(), matches=new Map();
  for (const {id,data} of rows) {
    const age=now-Date.parse(data.createdAt);
    if (!Number.isFinite(age) || age<0 || age>14*86400000 || data.status==='Resolved' || data.sensitive) continue;
    const issue=incidents.find(([, ...patterns])=>patterns.every(pattern=>pattern.test(data.description)));
    const locality=words(data.location==='Pending location review' ? data.locationText : data.location).join(' ');
    const site=landmark(data);
    if (!locality || genericPlaces.has(locality) || site.length<5 || genericPlaces.has(site) || words(site).length<2) continue;
    const description=words(data.description);
    if (!issue && new Set(description).size<5) continue;
    const key=JSON.stringify([data.desk,data.category,locality,site,issue?.[0] ?? description.join(' ')]);
    const group=groups.get(key) || [];
    group.push(id);
    groups.set(key,group);
    matches.set(id,{group,issue:issue?.[0] ?? 'Matching report description'});
  }
  return matches;
}
