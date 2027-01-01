import type { Dashjoin } from '@dashjoin/test';
import { expect, test } from '@dashjoin/test';
import { failedCalls, testConcept } from './helpers';

const db = 'postgres';
/** a backup file of its own: the tests never write the real one */
const backupOf = (key: string) => `${key}-backup`;
const call = (dj: Dashjoin, name: string, args: object) => dj.expression(`$call('${name}', ${JSON.stringify(args)})`);
const track = (dj: Dashjoin, backup: string) => dj.track('config', 'dj-config', backup);

test('lost decisions come back from the file, newer ones stay', async ({ dj }) => {
  await dj.login();
  const t = await testConcept(dj);
  const backup = backupOf(t.key);
  const [one, two] = t.structures.map(t.structureMatch);
  const read = (id: string) => dj.read(db, 'structure_match', id);
  const review = (id: string, status: string) => call(dj, 'review', { table: 'structure_match', ids: [id], status });
  await dj.expression(`$call('suggest-matches')`);
  await review(one, 'confirmed');
  await review(two, 'rejected');
  track(dj, backup);
  expect(await call(dj, 'save-decisions', { backup })).toContain('decisions saved');
  expect(await call(dj, 'save-decisions', { backup })).toBe('Nothing to save');
  const before = await read(one);
  const field = await dj.read(db, 'field_match', t.fieldMatch(t.structures[0], 'alpha'));
  expect(field.status).toBe('confirmed');

  // lose the first decision with its fields, and change the second one after saving
  await dj.expression(`$delete('${db}', 'structure_match', '${one}')`);
  await dj.expression(`$delete('${db}', 'field_match', '${field.id}')`);
  await review(two, 'false friend');
  // saving now would lose what is only in the file
  await expect(call(dj, 'save-decisions', { backup })).rejects.toThrow(/Restore them first/);

  await call(dj, 'restore-decisions', { backup });
  expect(await read(one)).toEqual(before);
  expect(await dj.read(db, 'field_match', field.id)).toEqual(field);
  expect((await read(two)).status).toBe('false friend');
  // a suggestion is replaced by the saved decision
  await review(one, 'suggested');
  await call(dj, 'restore-decisions', { backup });
  expect((await read(one)).status).toBe('confirmed');

  await review(one, 'suggested');
  await call(dj, 'save-decisions', { backup, remove: true });
  expect(await call(dj, 'compare-decisions', { backup })).toMatchObject({ unsaved: 0, missing: 0 });
});

test('an added concept and a dismissal come back', async ({ dj }) => {
  await dj.login();
  const key = (await testConcept(dj)).key;
  const backup = backupOf(key);
  const time = '2026-01-01T00:00:00.000Z';
  const [added, dismissed] = [`${key}added`, `${key}dismissed`];
  const rows: [string, any][] = [
    ['concept', { id: added, name: added, type: 'entity', description: "It's \\ a \"test\"\nwith 2 lines, ü", synonyms: added, sort: 999 }],
    ['concept_relation', { id: `${added}:colour`, concept: added, name: 'colour', target: 'Text', synonyms: `${added}colour`, sort: 1 }],
    ['concept_suggestion', { id: added, status: 'on the map', concept: added, reviewed_by: 'someone', reviewed_at: time }],
    ['concept_suggestion', { id: dismissed, status: 'dismissed', reviewed_by: 'someone', reviewed_at: time }],
  ];
  for (const [table, r] of rows) await dj.create(db, table, r.id, r);
  const readAll = () => Promise.all(rows.map(([table, r]) => dj.read(db, table, r.id)));
  const before = await readAll();
  track(dj, backup);
  await call(dj, 'save-decisions', { backup });
  for (const [table, r] of rows) await dj.expression(`$delete('${db}', '${table}', '${r.id}')`);

  expect(await call(dj, 'restore-decisions', { backup })).toBe('Restored: 1 concepts, 0 reviews, 2 decisions on suggestions');
  expect(await readAll()).toEqual(before);
});

test('restoring without a file changes nothing', async ({ dj }) => {
  await dj.login();
  const { key } = await testConcept(dj);
  expect(await call(dj, 'restore-decisions', { backup: backupOf(key) })).toBe('Restored: 0 concepts, 0 reviews, 0 decisions on suggestions');
});

test('the backup page compares the database with the file', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Backup');
  const c = await call(dj, 'compare-decisions', {});
  await expect(dj.widget('Decisions')).toContainText('in the database');
  await expect(dj.widget('Decisions')).toContainText(String(c.lines.length));
  for (const name of ['Save', 'Restore', 'Save and remove']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  expect(failed).toEqual([]);
});
