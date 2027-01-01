import { expect, test } from '@dashjoin/test';
import { failedCalls, testConcept } from './helpers';

const maps: [string, string, string[]][] = [
  ['payments', 'Payments: concepts and where they occur', ['Address', 'Refund', 'Dispute', 'Payout']],
  ['buildings', 'Buildings: concepts and where they occur', ['Address', 'Site', 'Building', 'Floor', 'Room', 'Zone', 'Data point']],
];
for (const [cluster, title, concepts] of maps) {
  test(`the ${cluster} map shows every concept for every source`, async ({ dj, page }) => {
    const failed = failedCalls(page);
    await dj.login();
    await dj.goPage('Map');
    const map = dj.widget(title);
    const line = (concept: string) => map.locator('tbody tr').filter({ has: page.locator('td[data-column="concept"]').getByText(concept, { exact: true }) });

    const rows = await dj.query('postgres', 'map', { cluster });
    expect([...new Set(rows.map((r) => r.concept))]).toEqual(expect.arrayContaining(concepts));
    for (const r of rows) {
      const text = r.confirmed > 0 ? `✓ ${r.confirmed} confirmed` : r.suggested > 0 ? `? ${r.suggested} suggested` : 'no match';
      await expect(line(r.concept).locator(`td[data-column="${r.source}"]`), `${r.concept} in ${r.source}`).toHaveText(text);
    }
    await expect(page.locator('[role="alert"]')).toHaveCount(0);
    expect(failed).toEqual([]);
  });
}

test('sources and concepts of one cluster stay out of the other', async ({ dj }) => {
  await dj.login();
  const names = async (cluster: string) => new Set((await dj.query('postgres', 'map', { cluster })).flatMap((r) => [r.concept, r.source]));
  const [payments, buildings] = [await names('payments'), await names('buildings')];
  for (const n of ['Refund', 'Stripe API', 'PayPal Orders']) expect([payments.has(n), buildings.has(n)], n).toEqual([true, false]);
  for (const n of ['Floor', 'BOT', 'Brick', 'RealEstateCore']) expect([payments.has(n), buildings.has(n)], n).toEqual([false, true]);
  for (const n of ['Address', 'schema.org']) expect([payments.has(n), buildings.has(n)], n).toEqual([true, true]);
});

test('a floor is shown in the words of each building ontology', async ({ dj, page }) => {
  await dj.login();
  await dj.goPage('Map');
  const row = dj.widget('Buildings: one meaning, many names').locator('tbody tr').filter({ has: page.locator('td[data-column="meaning"]').getByText('Floor', { exact: true }) });
  await expect(row.locator('td[data-column="BOT"]')).toContainText('Storey');
  await expect(row.locator('td[data-column="RealEstateCore"]')).toContainText('Level');
  await expect(row.locator('td[data-column="Brick"]')).toContainText('deprecated');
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
  const cell = () => dj.widget('Payments: concepts and where they occur')
    .locator('tbody tr', { hasText: t.concept.name }).locator(`td[data-column="${t.source.title}"]`);
  await dj.goPage('Map');
  await expect(cell()).toHaveText('no match');
  await dj.expression("$call('suggest-matches')");
  await page.reload();
  await expect(cell()).toHaveText('? 2 suggested');
  await dj.expression(`$call('review', {'table': 'structure_match', 'ids': ['${t.structureMatch(t.structures[0])}'], 'status': 'confirmed'})`);
  await page.reload();
  await expect(cell()).toHaveText('✓ 1 confirmed');
});

test('a name on the map leads to its structure, and from there to its source', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Map');
  await dj.widget('Address: one meaning, many names').locator('td[data-column="PayPal Orders"]').getByRole('link', { name: /^admin_area_2/ }).click();
  await expect(page.getByRole('heading', { name: 'address_portable', exact: true })).toBeVisible();
  const row = dj.widget('Fields').locator('tbody tr').filter({ has: page.locator('td[data-column="field"]').getByText('postal_code', { exact: true }) });
  await expect(row.locator('td[data-column="meaning"]')).toContainText('postal code');

  await page.getByRole('link', { name: 'PayPal Orders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'PayPal Orders', exact: true })).toBeVisible();
  // the structures on the map come first
  await expect(dj.widget('Structures').locator('tbody tr').first().locator('td[data-column="concept"]')).toContainText('Address');
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('every menu entry opens a page without errors', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  const entries = await dj.expression("($m := $read('config', 'widget', 'dj-sidenav').layout.expression ~> $eval; [$m.href, $m.children.href])");
  expect(entries).toContain('/page/Map');
  for (const c of ['address', 'refund', 'dispute', 'payout']) expect(entries).toContain(`/resource/postgres/concept/${c}`);
  for (const href of entries) {
    await page.goto(new URL(href, process.env.DJ_URL).toString());
    const content = href === '/page/Backup' ? dj.widget('Decisions') : page.locator('section[data-widget="table"] tbody tr').first();
    await expect(content, href).toBeVisible();
    await expect(page.locator('[role="alert"]'), href).toHaveCount(0);
  }
  expect(failed).toEqual([]);
});
