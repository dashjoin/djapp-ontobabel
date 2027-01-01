import type { Dashjoin } from '@dashjoin/test';
import { expect, test } from '@dashjoin/test';
import { failedCalls } from './helpers';

const db = 'postgres';
const time = '2026-01-01T00:00:00.000Z';
const suggestions = async (dj: Dashjoin) => Object.fromEntries((await dj.query(db, 'suggest-concepts')).map((s: any) => [s.name, s]));
const review = (dj: Dashjoin, name: string, action: string) => dj.expression(`$call('review-concept', {'names': ['${name}'], 'action': '${action}'})`);

/** the same structure at two publishers of its own. Names have letters only: the rule ignores digits */
async function recurring(dj: Dashjoin, fields = ['colour', 'weight']) {
  const name = 'zztest' + [...dj.runId.toLowerCase()].map((c) => (/[0-9]/.test(c) ? 'ghijklmnop'[+c] : c)).join('').replace(/[^a-z]/g, '') + 'x';
  for (const p of ['one', 'two']) {
    const source = `${name}${p}`;
    await dj.create(db, 'publisher', source, { id: source, name: source });
    await dj.create(db, 'source', source, { id: source, publisher: source, title: source, format: 'openapi', standing: 'application', loaded_at: time });
    const structure = `${source}:${name}`;
    // the second publisher writes the name differently
    await dj.create(db, 'structure', structure, { id: structure, source, name: p === 'one' ? name : `${name}_details`, kind: 'schema', description: 'Test data. More text.', field_count: fields.length + 1, seen_at: time });
    for (const f of [...fields, `only_${p}`]) {
      await dj.create(db, 'field', `${structure}:${f}`, { id: `${structure}:${f}`, source, structure, path: f, type: 'string', seen_at: time });
      dj.track(db, 'field_match', `${name}:${f}|${structure}:${f}`);
    }
    dj.track(db, 'structure_match', `${name}|${structure}`);
  }
  for (const f of fields) dj.track(db, 'concept_relation', `${name}:${f}`);
  dj.track(db, 'concept', name);
  dj.track(db, 'concept_suggestion', name);
  return name;
}

test('the rule finds the known concepts again without being told', async ({ dj }) => {
  await dj.login();
  const s = await suggestions(dj);
  for (const name of ['address', 'refund', 'dispute', 'payout', 'invoice', 'product', 'customer', 'order']) {
    expect(s[name], name).toBeTruthy();
    expect(s[name].publishers, name).toBeGreaterThanOrEqual(2);
  }
  for (const name of ['address', 'refund', 'dispute', 'payout']) expect(s[name].status, name).toBe('on the map');
  expect(s.error).toBeUndefined();
});

test('a suggestion becomes a concept with matches, and can be taken back', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  const name = await recurring(dj);
  const s = (await suggestions(dj))[name];
  expect(s).toMatchObject({ status: 'suggested', publishers: 2, structures: 2, shared_fields: 'colour, weight' });

  await dj.goPage('Suggestions');
  const act = async (widget: string, button: string) => {
    const w = dj.widget(widget);
    await w.locator('tbody tr', { hasText: name }).getByRole('checkbox').check();
    await w.getByRole('button', { name: button, exact: true }).click();
  };
  const row = (widget: string) => dj.widget(widget).locator('tbody tr', { hasText: name });
  // the rows may be on a later page of the table
  await dj.widget('Suggestions').getByRole('combobox').last().selectOption('100');
  await act('Suggestions', 'Add to the map');
  await expect(row('On the map or dismissed')).toContainText('on the map');
  await expect(row('Suggestions')).toHaveCount(0);

  for (const p of ['one', 'two']) {
    const id = `${name}|${name}${p}:${name}`;
    expect((await dj.read(db, 'structure_match', id)).status, id).toBe('suggested');
  }
  await dj.goRecord(db, 'concept', name);
  await expect(dj.widget('Perspectives').locator('tbody tr', { hasText: 'weight' }).first()).toContainText('weight ?');

  await dj.goPage('Suggestions');
  await act('On the map or dismissed', 'Take back');
  await expect(row('On the map or dismissed')).toHaveCount(0);
  expect((await suggestions(dj))[name].status).toBe('suggested');
  expect(await dj.expression(`$count($all('${db}', 'concept')[id = '${name}']) + $count($all('${db}', 'structure_match')[concept = '${name}']) + $count($all('${db}', 'concept_relation')[concept = '${name}'])`)).toBe(0);
  expect(failed).toEqual([]);
});

test('a concept with reviewed matches cannot be taken back', async ({ dj }) => {
  await dj.login();
  const name = await recurring(dj);
  await review(dj, name, 'accept');
  const match = `${name}|${name}one:${name}`;
  await dj.expression(`$call('review', {'table': 'structure_match', 'ids': ['${match}'], 'status': 'confirmed'})`);
  await expect(review(dj, name, 'undo')).rejects.toThrow(/already reviewed/);
  expect((await dj.read(db, 'structure_match', match)).status).toBe('confirmed');
  expect((await suggestions(dj))[name].status).toBe('on the map');
});

test('dismissing is remembered, and doubtful requests are refused', async ({ dj }) => {
  await dj.login();
  const name = await recurring(dj, ['colour']);
  await expect(review(dj, name, 'accept')).rejects.toThrow(/Too few shared field names/);
  await expect(review(dj, 'address', 'accept')).rejects.toThrow(/Already on the map/);
  await expect(review(dj, name, 'delete')).rejects.toThrow(/Unknown action/);
  await review(dj, name, 'dismiss');
  expect((await suggestions(dj))[name].status).toBe('dismissed');
  await review(dj, name, 'undo');
  expect((await suggestions(dj))[name].status).toBe('suggested');
});
