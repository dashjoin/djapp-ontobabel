import { expect, test } from '@dashjoin/test';
import { matches, testConcept } from './helpers';

// what the rules must find in the real sources, whatever a person decided about it since
test('the rules find refunds, disputes and payouts', async ({ dj }) => {
  await dj.login();
  await dj.expression("$call('suggest-matches')");
  const expected: [string, string, Record<string, string>][] = [
    ['refund', 'stripe:refund', { amount: 'amount', payment: 'charge', reason: 'reason' }],
    ['refund', 'paypal-payments:refund', { amount: 'amount', reason: 'note_to_payer', created: 'create_time' }],
    ['dispute', 'stripe:dispute', { amount: 'amount', evidence: 'evidence', payment: 'charge' }],
    ['dispute', 'paypal-disputes:dispute', { amount: 'dispute_amount', evidence: 'evidences', payment: 'disputed_transactions' }],
    ['dispute', 'paypal-disputes:dispute_info', { amount: 'dispute_amount', reason: 'reason', status: 'status' }],
    ['payout', 'stripe:payout', { amount: 'amount', arrival: 'arrival_date', destination: 'destination' }],
  ];
  for (const [concept, structure, fields] of expected) {
    expect(await dj.read('postgres', 'structure_match', `${concept}|${structure}`), `${concept} ${structure}`).toBeTruthy();
    for (const [meaning, path] of Object.entries(fields)) {
      const id = `${concept}:${meaning}|${structure}:${path}`;
      expect(await dj.read('postgres', 'field_match', id), id).toBeTruthy();
    }
  }
});

test('schema.org has no structure for a refund, dispute or payout', async ({ dj }) => {
  await dj.login();
  for (const concept of ['refund', 'dispute', 'payout']) {
    const found = Object.values(await matches(dj, 'structure_match', `${concept}|schemaorg:`)).filter((m) => m.origin === 'rule');
    expect(found, concept).toEqual([]);
  }
});

// PayPal Payouts pay other people, a payout on the map goes to the business itself
test('PayPal Payouts are not suggested as a payout', async ({ dj }) => {
  await dj.login();
  const found = Object.values(await matches(dj, 'structure_match', 'payout|paypal-payouts:')).filter((m) => m.status === 'suggested');
  expect(found).toEqual([]);
});

test('an entity needs a fitting name, a value does not', async ({ dj }) => {
  await dj.login();
  const t = await testConcept(dj);
  const [one, two] = t.structures;
  await dj.expression(`$update('postgres', 'concept', '${t.key}', {'type': 'entity', 'synonyms': '${t.key}'})`);
  await dj.expression(`$update('postgres', 'structure', '${one}', {'name': 'other_${t.key}'})`);
  await dj.expression("$call('suggest-matches')");
  // both structures have all fields, but only the first is called like the concept
  expect(Object.keys(await matches(dj, 'structure_match', t.key))).toEqual([t.structureMatch(one)]);

  await dj.expression(`$update('postgres', 'concept', '${t.key}', {'type': 'value'})`);
  await dj.expression("$call('suggest-matches')");
  expect(Object.keys(await matches(dj, 'structure_match', t.key)).sort()).toEqual([t.structureMatch(one), t.structureMatch(two)].sort());
});

test('an address described with OWL restrictions is found too', async ({ dj }) => {
  await dj.login();
  const address = 'vcard:Address';
  const match = (await matches(dj, 'structure_match', `address|${address}`))[`address|${address}`];
  expect(match.score).toBeGreaterThanOrEqual(80);
  const fields = await matches(dj, 'field_match', `|${address}:`);
  const found = Object.fromEntries(Object.values(fields).map((f: any) => [f.relation, f.field]));
  expect(found).toMatchObject({
    'address:street': `${address}:street-address`,
    'address:city': `${address}:locality`,
    'address:region': `${address}:region`,
    'address:postcode': `${address}:postal-code`,
    'address:country': `${address}:country-name`,
  });
});

test('parts of a building are found by name, and their neighbours raise the score', async ({ dj }) => {
  await dj.login();
  const score = async (concept: string, structure: string) => (await matches(dj, 'structure_match', `${concept}|${structure}`))[`${concept}|${structure}`]?.score;
  for (const [concept, ...structures] of [
    ['building', 'bot:Building', 'brick:Building', 'rec:Building'],
    ['floor', 'bot:Storey', 'brick:Floor', 'rec:Level'],
    ['room', 'bot:Space', 'rec:Room'],
    ['site', 'bot:Site', 'brick:Site', 'rec:Site'],
  ]) for (const s of structures) expect(await score(concept, s), s).toBeGreaterThanOrEqual(80);
  // any place at all, not a room: the name fits, the position does not
  expect(await score('room', 'rec:Space')).toBeLessThan(60);
  // kinds of a part are not the part itself
  expect(await score('zone', 'rec:HVACZone')).toBeUndefined();
});

test('an address connects the clusters', async ({ dj }) => {
  await dj.login();
  const id = 'address|rec:PostalAddress';
  expect((await matches(dj, 'structure_match', id))[id].score).toBe(100);
});
