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
