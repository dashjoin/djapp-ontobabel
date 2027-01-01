import { expect, test } from '@dashjoin/test';
import { call, db, failedCalls, link, removeTestSources, review, statusOf, testSource, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

/** a backup file of its own, so that tests never touch the real one */
const backupOf = (dj: any) => {
  const id = `${word(dj)}backup`;
  dj.track('config', 'dj-config', id);
  return id;
};

test('lost decisions come back from the file, newer ones stay', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha']);
  const b = await testSource(dj, 'b', w, ['alpha']);
  const c = await testSource(dj, 'c', `${w}_more`, ['alpha']);
  const backup = backupOf(dj);
  const id = link(a, b);
  const byHand = link(a, c);
  await call(dj, 'suggest');
  await review(dj, 'class_link', [id], 'approved');
  await call(dj, 'link', { table: 'class_link', a, b: c });
  await call(dj, 'save-decisions', { backup });
  expect(await call(dj, 'compare-decisions', { backup })).toMatchObject({ unsaved: 0, missing: 0 });

  await dj.expression(`$delete('${db}', 'class_link', '${id}')`);
  await dj.expression(`$delete('${db}', 'class_link', '${byHand}')`);
  expect(await call(dj, 'compare-decisions', { backup })).toMatchObject({ missing: 2 });
  await expect(call(dj, 'save-decisions', { backup })).rejects.toThrow(/Restore them first/);
  expect(await call(dj, 'restore-decisions', { backup })).toBe('Restored: 0 sources, 2 decisions');
  expect(await statusOf(dj, 'class_link', id)).toBe('approved');
  expect(await dj.read(db, 'class_link', byHand)).toMatchObject({ status: 'approved', reason: 'added by hand' });

  await review(dj, 'class_link', [id], 'rejected');
  await call(dj, 'restore-decisions', { backup });
  expect(await statusOf(dj, 'class_link', id)).toBe('rejected');
});

test('the backup page compares the database with the file', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Backup');
  const c = await call(dj, 'compare-decisions');
  await expect(dj.widget('Sources and decisions')).toContainText(String(c.lines.length));
  for (const name of ['Save', 'Restore', 'Save and remove']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  expect(failed).toEqual([]);
});
