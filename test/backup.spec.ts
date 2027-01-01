import { expect, test } from '@dashjoin/test';
import { call, db, failedCalls, link, removeTestSources, review, statusOf, testSource, word } from './helpers';

/** every call here is limited to the sources of the test, so that tests never touch the real files. Removing them also removes their files */
test.afterEach(async ({ dj }) => {
  const sources = await removeTestSources(dj);
  if (!sources.length) return;
  await call(dj, 'save-decisions', { sources, remove: true });
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ unsaved: 0, missing: 0, saved: [] });
  expect(await dj.expression(`$count($all('config', 'links')[$contains(ID, '${word(dj)}')])`)).toBe(0);
});

const sourceOf = (cls: string) => cls.split(':')[0];
const fileOf = (a: string, b: string) => [sourceOf(a), sourceOf(b)].sort().join('--');
const table = async (dj: any, file: string) => (await dj.read('config', 'links', file)).string as string;

test('lost decisions come back from the files, newer ones stay', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha']);
  const b = await testSource(dj, 'b', w, ['alpha']);
  const c = await testSource(dj, 'c', `${w}_more`, ['alpha']);
  const sources = [a, b, c].map(sourceOf);
  const id = link(a, b);
  const byHand = link(a, c);
  await call(dj, 'suggest');
  await review(dj, 'class_link', [id], 'approved');
  await call(dj, 'link', { table: 'class_link', a, b: c });
  await call(dj, 'save-decisions', { sources });
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ unsaved: 0, missing: 0 });
  expect(await call(dj, 'save-decisions', { sources })).toBe('Nothing to save');

  await dj.expression(`$delete('${db}', 'class_link', '${id}')`);
  await dj.expression(`$delete('${db}', 'class_link', '${byHand}')`);
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ missing: 2 });
  await expect(call(dj, 'save-decisions', { sources })).rejects.toThrow(/Restore them first/);
  expect(await call(dj, 'restore-decisions', { sources })).toBe('Restored: 0 sources, 2 decisions');
  expect(await statusOf(dj, 'class_link', id)).toBe('approved');
  expect(await dj.read(db, 'class_link', byHand)).toMatchObject({ status: 'approved', reason: 'added by hand' });
  /* the day survives the way to the file and back */
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ unsaved: 0, missing: 0 });

  await review(dj, 'class_link', [id], 'rejected');
  await call(dj, 'restore-decisions', { sources });
  expect(await statusOf(dj, 'class_link', id)).toBe('rejected');
});

test('each pair of sources has a table without email addresses', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha']);
  const b = await testSource(dj, 'b', w, ['alpha']);
  const c = await testSource(dj, 'c', w, ['alpha']);
  const sources = [a, b, c].map(sourceOf);
  await call(dj, 'suggest');
  await call(dj, 'link', { table: 'class_link', a, b });
  await call(dj, 'link', { table: 'class_link', a: c, b });
  await review(dj, 'class_link', [link(b, c)], 'rejected');
  await dj.expression(`$update('${db}', 'class_link', '${link(a, b)}', {'reviewed_by': 'jo@example.com', 'reason': 'says "same",\\tand more'})`);
  await call(dj, 'save-decisions', { sources });
  const ab = await table(dj, fileOf(a, b));
  expect(ab).toContain(`#  ${sourceOf(a)}: https://example.com/${sourceOf(a)}.json#`);
  expect(ab).toContain(`\n${a}\tskos:exactMatch\t\t${b}\tsemapv:ManualMappingCuration\tjo\trdfs class\t`);
  expect(ab).toContain('\t"says ""same"",\tand more"\n');
  expect(ab).not.toContain('@');
  expect(ab).not.toContain(c);
  expect(await table(dj, fileOf(b, c))).toContain(`\n${b}\tskos:exactMatch\tNot\t${c}\t`);
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ unsaved: 0, missing: 0 });
});

test('a table and a source edited in git reach the database', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', 'beta']);
  const b = await testSource(dj, 'b', `${w}_more`, ['gamma', 'delta']);
  const sources = [a, b].map(sourceOf);
  await call(dj, 'save-decisions', { sources });
  const head = 'subject_id\tpredicate_id\tpredicate_modifier\tobject_id\tmapping_justification\tauthor_label\tsubject_type\tmapping_date\tcomment';
  /* by hand: the larger id first, no date, no comment */
  const rows = [
    `${b}\tskos:exactMatch\t\t${a}\tsemapv:ManualMappingCuration\tjo\trdfs class\t\t`,
    `${b}:gamma\tskos:exactMatch\t\t${a}:alpha\tsemapv:ManualMappingCuration\tjo\trdf property\t2026-01-02\tchecked`,
    `${a}:beta\tskos:exactMatch\tNot\t${b}:delta\tsemapv:ManualMappingCuration\tjo\trdf property\t2026-01-02\t`,
  ];
  const write = (text: string) => dj.expression(`$create('config', 'links', $parseJson(${JSON.stringify(JSON.stringify({ ID: fileOf(a, b), string: text, 'string-pointer': 'sssom.tsv' }))}))`);
  await write([head, ...rows, ''].join('\n'));
  await dj.expression(`$update('config', 'source', '${sources[0]}', {'title': 'From git'})`);
  expect(await call(dj, 'restore-decisions', { sources })).toBe('Restored: 1 sources, 3 decisions');
  expect(await dj.read(db, 'source', sources[0])).toMatchObject({ title: 'From git' });
  expect(await statusOf(dj, 'class_link', link(a, b))).toBe('approved');
  expect(await dj.read(db, 'property_link', link(`${a}:alpha`, `${b}:gamma`))).toMatchObject({ status: 'approved', reviewed_by: 'jo', reason: 'checked' });
  expect(await dj.read(db, 'property_link', link(`${a}:beta`, `${b}:delta`))).toMatchObject({ status: 'rejected' });
  expect(await call(dj, 'compare-decisions', { sources })).toMatchObject({ unsaved: 0, missing: 0 });

  await dj.expression(`$update('config', 'links', '${fileOf(a, b)}', {'string': $replace($read('config', 'links', '${fileOf(a, b)}').string, 'skos:exactMatch', 'skos:broadMatch')})`);
  await expect(call(dj, 'restore-decisions', { sources })).rejects.toThrow(/sssom.tsv: cannot read the line/);
  await dj.expression(`$delete('config', 'links', '${fileOf(a, b)}')`);
});

test('the backup page compares the database with the files', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Backup');
  const c = await call(dj, 'compare-decisions');
  await expect(dj.widget('Sources and decisions')).toContainText(String(c.lines.length));
  for (const name of ['Save', 'Restore', 'Save and remove']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  expect(failed).toEqual([]);
});
