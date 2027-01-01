import { expect, test } from '@dashjoin/test';
import { failedCalls, testConcept } from './helpers';

test('the map shows Address for every source', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Map');
  const map = dj.widget('The map: concepts and where they occur');
  await expect(map.locator('tbody tr', { hasText: 'Address' })).toBeVisible();

  const rows = await dj.query('postgres', 'map');
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows.filter((r) => r.concept === 'Address')) {
    const text = r.confirmed > 0 ? `${r.confirmed} confirmed` : r.suggested > 0 ? `${r.suggested} suggested` : 'no match';
    await expect(map.locator('tbody tr', { hasText: 'Address' }).locator(`td[data-column="${r.source}"]`)).toHaveText(text);
  }
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('Address is shown in the words of each source', async ({ dj, page }) => {
  await dj.login();
  await dj.goPage('Map');
  const table = dj.widget('Address: one meaning, many names');
  const names: [string, string, string][] = [
    ['street', 'Stripe API', 'line1'],
    ['street', 'schema.org', 'streetAddress'],
    ['city', 'PayPal Orders', 'admin_area_2'],
    ['state or region', 'PayPal Orders', 'admin_area_1'],
    ['country', 'schema.org', 'addressCountry'],
  ];
  for (const [meaning, source, field] of names) {
    const row = table.locator('tbody tr').filter({ has: page.locator('td[data-column="meaning"]').getByText(meaning, { exact: true }) });
    await expect(row.locator(`td[data-column="${source}"]`), `${meaning} in ${source}`).toContainText(field);
  }
});

test('the map leads to the concept page', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Map');
  await page.getByRole('link', { name: 'Open Address' }).click();
  await expect(page.getByRole('heading', { name: 'Address', exact: true })).toBeVisible();
  for (const title of ['Perspectives', 'Structures', 'Fields']) {
    await expect(dj.widget(title).locator('tbody tr').first()).toBeVisible();
  }
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('a cell goes from no match to suggested to confirmed', async ({ dj, page }) => {
  await dj.login();
  const t = await testConcept(dj);
  const cell = () => dj.widget('The map: concepts and where they occur')
    .locator('tbody tr', { hasText: t.concept.name }).locator(`td[data-column="${t.source.title}"]`);
  await dj.goPage('Map');
  await expect(cell()).toHaveText('no match');
  await dj.expression("$call('suggest-matches')");
  await page.reload();
  await expect(cell()).toHaveText('2 suggested');
  await dj.expression(`$call('review', {'table': 'structure_match', 'ids': ['${t.structureMatch(t.structures[0])}'], 'status': 'confirmed'})`);
  await page.reload();
  await expect(cell()).toHaveText('1 confirmed');
});
