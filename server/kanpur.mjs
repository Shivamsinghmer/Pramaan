import { readFileSync } from 'node:fs';

const villageData = JSON.parse(readFileSync(new URL('../data/kanpur-lgd.json', import.meta.url), 'utf8'));

export const districts = Object.freeze(['Kanpur Nagar']);
export const categories = {
  ration: { label: 'Ration', icon: 'package', days: 7 },
  water: { label: 'Drinking water', icon: 'droplet', days: 5 },
  power: { label: 'Electricity', icon: 'bolt', days: 2 },
  roads: { label: 'Roads', icon: 'route', days: 14 },
  anganwadi: { label: 'Anganwadi', icon: 'school', days: 15 },
  sanitation: { label: 'Sanitation', icon: 'trash', days: 4 },
};

const urban = [
  ['govind-nagar', 'Govind Nagar', ['govind nagar', 'गोविंद नगर', 'गोविन्द नगर', 'گووند نگر', 'گوونِد نگر', 'گووندنگر']],
  ['kidwai-nagar', 'Kidwai Nagar', ['kidwai nagar', 'किदवई नगर']],
  ['barra', 'Barra', ['barra', 'बर्रा']],
  ['kakadeo', 'Kakadeo', ['kakadeo', 'kakadev', 'काकादेव']],
  ['arya-nagar', 'Arya Nagar', ['arya nagar', 'आर्य नगर']],
  ['shastri-nagar', 'Shastri Nagar', ['shastri nagar', 'शास्त्री नगर']],
  ['gujaini', 'Gujaini', ['gujaini', 'गुजैनी']],
  ['kalyanpur-city', 'Kalyanpur (city)', ['kalyanpur city', 'urban kalyanpur', 'कल्याणपुर शहर']],
  ['cantt', 'Kanpur Cantonment', ['kanpur cantt', 'kanpur cantonment', 'कानपुर कैंट', 'छावनी']],
].map(([id, label, aliases]) => ({ id, label, aliases, kind: id === 'cantt' ? 'cantonment' : 'city' }));

const rural = villageData.villages.map(([code, label, tehsil]) => ({
  id: 'lgd-' + code, label, tehsil, kind: 'village', lgdCode: code
}));
const places = new Map([...urban, ...rural].map(place => [place.id, place]));
const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
export function publicPlace(place) {
  if (!place) return null;
  const { aliases, ...publicFields } = place;
  return publicFields;
}
export function searchPlaces(query = '', count = 20) {
  const key = normalize(query);
  if (!key) return urban.map(publicPlace);
  const results = [...places.values()].filter(place => [place.label, place.tehsil, place.lgdCode, ...(place.aliases || [])]
    .some(value => normalize(value).includes(key)));
  return results.slice(0, count).map(publicPlace);
}
export function resolvePlace(placeId, description) {
  if (placeId) return publicPlace(places.get(placeId));
  const key = normalize(description);
  if (!key) return null;
  const hits = [...places.values()].filter(place => [place.label, ...(place.aliases || [])]
    .some(name => normalize(name) === key));
  return hits.length === 1 ? publicPlace(hits[0]) : null;
}
export function getPlace(placeId) { return publicPlace(places.get(placeId)); }
export const geography = {
  district: 'Kanpur Nagar', sources: villageData.sources, villageCount: rural.length,
};

export const desks = {
  'ration-supply': 'Food and Civil Supplies',
  'city-water': 'Urban drinking water',
  'rural-water': 'Rural drinking water',
  'city-power': 'Urban electricity',
  'rural-power': 'Rural electricity',
  'city-roads': 'Municipal roads',
  'rural-roads': 'Rural roads',
  'pwd-roads': 'Public Works roads',
  'child-development': 'Child Development',
  'city-sanitation': 'Municipal sanitation',
  'rural-sanitation': 'Rural sanitation',
  'district-intake': 'District intake and jurisdiction review',
  'priority-review': 'Priority human review',
};

export function route(category, place, roadOwner, urgent) {
  if (urgent === 'emergency') return ['priority-review', 'The report describes possible immediate danger.'];
  if (!category || !place || place.kind === 'cantonment')
    return ['district-intake', place?.kind === 'cantonment' ? 'Cantonment responsibility needs a staff check.' : 'Confirm the issue and its location.'];
  const area = place.kind === 'village' ? 'rural' : 'city';
  if (category === 'roads' && !roadOwner) return ['district-intake', 'Confirm who maintains this road.'];
  if (category === 'roads' && roadOwner !== (area === 'city' ? 'municipal' : 'rural') && roadOwner !== 'pwd')
    return ['district-intake', 'Confirm the road owner and locality before assignment.'];
  const desk = {
    ration:'ration-supply', water:area+'-water', power:area+'-power',
    roads:roadOwner === 'pwd' ? 'pwd-roads' : area+'-roads',
    anganwadi:'child-development', sanitation:area+'-sanitation',
  }[category];
  return [desk || 'district-intake', desk ? categories[category].label+' report in '+place.label+'.' : 'An operator will confirm the service.'];
}

export const evidenceRules = {
  ration: 'Record the period and evidence of delivery. A register entry alone records the shop’s claim.',
  water: 'Identify the source and record whether residents can draw water there.',
  power: 'Identify the asset or lane and record whether service returned at the reported location.',
  roads: 'Identify the affected stretch and record whether it is usable after the work.',
  anganwadi: 'Identify the centre and check the reported defect and whether the facility can be used.',
  sanitation: 'Identify the site and record whether collection or drainage resumed.',
};
