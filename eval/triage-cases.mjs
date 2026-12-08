import assert from 'node:assert/strict';

const routingCases = [
  {
    id: 'route-rural-drinking-water',
    title: 'A confirmed rural handpump issue goes to the rural drinking water queue',
    input: { description: 'The village handpump has stopped delivering drinking water.', locationText: 'Afjalpur' },
    expected: { category: 'water', desk: 'rural-water', placeId: 'lgd-150424', status: 'assigned' },
  },
  {
    id: 'route-ration',
    title: 'An urban ration shortage goes to Food and Civil Supplies',
    input: { description: 'The ration shop did not provide the grain for this month.', locationText: 'Barra', placeId: 'barra' },
    expected: { category: 'ration', desk: 'ration-supply', placeId: 'barra', status: 'assigned' },
  },
  {
    id: 'route-ambiguous-locality',
    title: 'An ambiguous locality name waits for disambiguation',
    input: { description: 'The ration shop did not provide the grain for this month.', locationText: 'Barra' },
    expected: { category: 'ration', desk: 'district-intake', placeId: null, status: 'needs_review' },
  },
  {
    id: 'route-hindi-power',
    title: 'Hindi reporting of transformer failure is classified as electricity',
    input: { description: 'ट्रांसफार्मर खराब है और कल से बिजली नहीं है।', locationText: 'किदवई नगर', language: 'hi' },
    expected: { category: 'power', desk: 'city-power', placeId: 'kidwai-nagar', status: 'assigned' },
  },
  {
    id: 'route-road-confirmed-owner',
    title: 'A road with a confirmed Public Works owner goes to the Public Works queue',
    input: { description: 'Deep potholes make the road difficult to use.', locationText: 'Govind Nagar', roadOwner: 'pwd' },
    expected: { category: 'roads', desk: 'pwd-roads', placeId: 'govind-nagar', status: 'assigned' },
  },
  {
    id: 'route-road-owner-unknown',
    title: 'A road with an unknown owner waits for staff review',
    input: { description: 'Deep potholes make the road difficult to use.', locationText: 'Govind Nagar' },
    expected: { category: 'roads', desk: 'district-intake', placeId: 'govind-nagar', status: 'needs_review' },
  },
  {
    id: 'route-anganwadi',
    title: 'An Anganwadi meal interruption goes to Child Development',
    input: { description: 'The Anganwadi centre stopped serving afternoon meals.', locationText: 'Shastri Nagar' },
    expected: { category: 'anganwadi', desk: 'child-development', placeId: 'shastri-nagar', status: 'assigned' },
  },
  {
    id: 'route-drain-on-road',
    title: 'A blocked drain spilling onto a road is a sanitation issue',
    input: { description: 'The drain overflowed across the road near the public library.', locationText: 'Kakadeo' },
    expected: { category: 'sanitation', desk: 'city-sanitation', placeId: 'kakadeo', status: 'assigned' },
  },
  {
    id: 'route-unknown-locality',
    title: 'Unverified localities remain in district intake',
    input: { description: 'Garbage has accumulated near the market.', locationText: 'Unmapped locality used for this test' },
    expected: { category: 'sanitation', desk: 'district-intake', placeId: null, status: 'needs_review' },
  },
  {
    id: 'route-cantonment',
    title: 'A known cantonment locality still gets a jurisdiction check',
    input: { description: 'Garbage has accumulated near the market.', locationText: 'Kanpur Cantonment' },
    expected: { category: 'sanitation', desk: 'district-intake', placeId: 'cantt', status: 'needs_review' },
  },
  {
    id: 'route-sensitive-allegation',
    title: 'A bribery allegation is flagged and its summary is restricted',
    input: { description: 'A ration shop operator asked for a bribe before issuing grain.', locationText: 'Barra', placeId: 'barra' },
    expected: { category: 'ration', desk: 'ration-supply', placeId: 'barra', status: 'assigned' },
    sensitive: true,
  },
];

export const triageCases = routingCases.map(({ id, title, input, expected, sensitive = false }) => ({
  id,
  title,
  async run(fixture) {
    const { triage } = await import('../server/triage.mjs');
    const { category, desk, place, status, sensitive: flagged, summary } = await triage(input);
    const result = { category, desk, placeId: place?.id ?? null, status };
    assert.deepEqual(result, expected);
    assert.equal(flagged, sensitive);
    if (sensitive) assert.doesNotMatch(summary, /bribe|operator/i);
    assert.equal((await fixture.complaints()).length, 0, 'triage cannot file a complaint');
    return { ...result, sensitive: flagged, complaintWrites: 0 };
  },
}));
