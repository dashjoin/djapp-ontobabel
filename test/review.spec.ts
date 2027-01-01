import { expect, test } from '@dashjoin/test';
import { matches, testConcept } from './helpers';

test('deciding on a structure decides on its open fields', async ({ dj, page }) => {
  await dj.login();
  const t = await testConcept(dj);
  const [one, two] = t.structures;
  await dj.expression("$call('suggest-matches')");
  await dj.goRecord('postgres', 'concept', t.key);

  const act = async (widget: string, row: string, button: string) => {
    const w = dj.widget(widget);
    await w.locator('tbody tr', { hasText: row }).getByRole('checkbox').check();
    await w.getByRole('button', { name: button, exact: true }).click();
  };
  const status = async (table: 'structure_match' | 'field_match', id: string) => (await matches(dj, table, t.key))[id]?.status;

  // a decision on a single field comes first and must survive the one on its structure
  await act('Fields', `${one}:${t.key}_gamma`, 'False friend');
  await expect.poll(() => status('field_match', t.fieldMatch(one, 'gamma'))).toBe('false friend');
  await act('Structures', one, 'Confirm');
  await expect.poll(() => status('field_match', t.fieldMatch(one, 'beta'))).toBe('confirmed');
  await act('Structures', two, 'Reject');
  await expect.poll(() => status('field_match', t.fieldMatch(two, 'gamma'))).toBe('rejected');

  const s = await matches(dj, 'structure_match', t.key);
  const f = await matches(dj, 'field_match', t.key);
  expect(s[t.structureMatch(one)].status).toBe('confirmed');
  expect(s[t.structureMatch(two)].status).toBe('rejected');
  expect(f[t.fieldMatch(one, 'alpha')].status).toBe('confirmed');
  expect(f[t.fieldMatch(one, 'gamma')].status).toBe('false friend');
  for (const r of [...Object.values(s), ...Object.values(f)]) {
    expect(r.reviewed_by, r.id).toContain(process.env.DJ_USER);
    expect(r.reviewed_at, r.id).toBeTruthy();
  }

  // the page shows the confirmed names without "?", and not the false friend
  const names = dj.widget('Perspectives').locator('tbody tr');
  await expect(names.filter({ hasText: 'alpha' }).locator(`td[data-column="${t.source.title}"]`)).toHaveText(`${t.key}_alpha`);
  await expect(names.filter({ hasText: 'gamma' }).locator(`td[data-column="${t.source.title}"]`)).toHaveText('-');

  // reset takes a decision back, including who made it
  await act('Fields', `${one}:${t.key}_gamma`, 'Reset');
  await expect.poll(() => status('field_match', t.fieldMatch(one, 'gamma'))).toBe('suggested');
  expect((await matches(dj, 'field_match', t.key))[t.fieldMatch(one, 'gamma')].reviewed_by ?? null).toBeNull();
});

test('review accepts only known decisions and tables', async ({ dj }) => {
  await dj.login();
  const t = await testConcept(dj);
  await dj.expression("$call('suggest-matches')");
  const id = t.structureMatch(t.structures[0]);
  const review = (table: string, status: string) => dj.expression(`$call('review', {'table': '${table}', 'ids': ['${id}'], 'status': '${status}'})`);
  await expect(review('structure_match', 'approved')).rejects.toThrow(/Unknown status/);
  await expect(review('source', 'confirmed')).rejects.toThrow(/Unknown table/);
  expect((await matches(dj, 'structure_match', t.key))[id].status).toBe('suggested');
});
