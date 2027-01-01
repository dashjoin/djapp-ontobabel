import { expect, test } from '@dashjoin/test';
import { matches, testConcept } from './helpers';

// needs internet access: the loaders read the published files of Stripe, PayPal and schema.org
test('a reload refreshes the sources and keeps every decision', async ({ dj }) => {
  test.setTimeout(180_000);
  await dj.login();
  const t = await testConcept(dj);
  const [one, two] = t.structures;
  await dj.expression("$call('suggest-matches')");
  const review = (table: string, id: string, status: string) =>
    dj.expression(`$call('review', {'table': '${table}', 'ids': ['${id}'], 'status': '${status}'})`);
  await review('field_match', t.fieldMatch(one, 'gamma'), 'false friend');
  await review('structure_match', t.structureMatch(one), 'confirmed');

  const decided = (table: string) => dj.expression(`[$all('postgres', '${table}')[status != 'suggested']^(id)]`);
  const sources = async () => Object.fromEntries((await dj.expression("[$all('postgres', 'source')]")).map((s: any) => [s.id, s.loaded_at]));
  const before = { structures: await decided('structure_match'), fields: await decided('field_match'), sources: await sources() };
  expect(before.fields.length).toBeGreaterThanOrEqual(3);

  for (const f of ['load-openapi', 'load-rdf', 'suggest-matches']) await dj.expression(`$call('${f}')`);

  // the decisions on the real sources too, including who decided and when
  expect(await decided('structure_match')).toEqual(before.structures);
  expect(await decided('field_match')).toEqual(before.fields);
  // what nobody decided on is still suggested, once
  const open = await matches(dj, 'structure_match', t.key);
  expect(Object.keys(open).sort()).toEqual([t.structureMatch(one), t.structureMatch(two)].sort());
  expect(open[t.structureMatch(two)].status).toBe('suggested');

  const after = await sources();
  for (const id of ['stripe', 'paypal-orders', 'paypal-payments', 'paypal-invoicing', 'paypal-products', 'paypal-disputes', 'paypal-payouts', 'schemaorg', 'vcard', 'bot', 'brick', 'rec']) {
    expect(new Date(after[id]).getTime(), `${id} was loaded again`).toBeGreaterThan(new Date(before.sources[id]).getTime());
  }
  for (const [source, id] of [['stripe', 'stripe:address'], ['paypal-orders', 'paypal-orders:address_portable'], ['schemaorg', 'schemaorg:PostalAddress']]) {
    const s = await dj.read('postgres', 'structure', id);
    expect(new Date(s.seen_at).getTime(), `${id} is current`).toBeGreaterThanOrEqual(new Date(after[source]).getTime());
  }
});
