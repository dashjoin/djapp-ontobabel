import { expect, test } from '@dashjoin/test';
import { call, db, failedCalls, link, removeTestSources, rows, statusOf, testSource, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

test('the homepage explains the app and links to every feature', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  expect((await dj.read('config', 'dj-config', 'homepage')).string).toBe('/page/Home');
  await dj.goPage('Home');
  await expect(page.locator('.ob-hero')).toContainText(String((await rows(dj, 'stats'))[0].sources));
  for (const title of ['How it works', 'What you can do', 'For admins']) await expect(page.getByRole('heading', { name: title })).toBeVisible();
  /* everything in the menu can be reached from here */
  const menu: string[] = await dj.expression("($m := $read('config', 'widget', 'dj-sidenav').layout.expression ~> $eval; [$m.href, $m.children.href])");
  const links = await page.locator('.ob-cards a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  for (const href of menu.filter((h) => h !== '/page/Home')) expect(links).toContain(href);
  await page.getByRole('link', { name: 'See the whole address' }).click();
  await expect(dj.widget('Properties').locator('tbody tr', { hasText: 'admin_area_2' }).first()).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: /^Look up other names/ }).click();
  await expect(dj.widget('What is it called elsewhere?').locator('tbody tr').first()).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('the groups page leads from a group to the class and to its other names', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Groups');
  const row = dj.widget('What is it called elsewhere?').locator('tbody tr', { hasText: 'address_portable' });
  await expect(row).toContainText('PostalAddress');
  await row.getByRole('link').first().click();
  const names = dj.widget('Properties').locator('tbody tr', { hasText: 'admin_area_2' }).first();
  await expect(names).toContainText(/addressLocality \([^)]*schema\.org/);
  for (const title of ['Same as', 'Class links', 'Property links']) await expect(dj.widget(title).locator('tbody tr').first()).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('the network shows every source and the links of a connection', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Network');
  const svg = page.getByRole('group', { name: 'Network of sources' });
  for (const s of await rows(dj, 'source-stats')) await expect(svg.getByRole('link', { name: s.title, exact: true })).toBeVisible();
  await expect(dj.widget('Connections').locator('tbody tr').first()).toBeVisible();
  await svg.getByRole('button', { name: /^BOT and RealEstateCore|^RealEstateCore and BOT/ }).press('Enter');
  await expect(page.getByTestId('links')).toContainText('Storey');
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('a link is approved and taken back on the review page', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', 'beta', 'gamma', 'delta']);
  const b = await testSource(dj, 'b', w, ['alpha', 'beta', 'gamma', 'delta']);
  await call(dj, 'suggest');
  await dj.goPage('Review');
  const row = (title: string) => dj.widget(title).locator('tbody tr', { hasText: w }).first();
  const act = async (title: string, button: string) => {
    await row(title).getByRole('checkbox').check();
    await dj.widget(title).getByRole('button', { name: button, exact: true }).click();
  };
  await act('Classes', 'Approve');
  await expect(row('Decided classes')).toContainText('approved');
  await expect(row('Classes')).toHaveCount(0);
  expect(await statusOf(dj, 'property_link', link(`${a}:alpha`, `${b}:alpha`))).toBe('approved');
  await act('Decided classes', 'Take back');
  await expect(row('Classes')).toBeVisible();
  expect(await statusOf(dj, 'class_link', link(a, b))).toBe('suggested');
  expect(failed).toEqual([]);
});

test('classes can be compared side by side', async ({ dj, page }) => {
  await dj.login();
  await dj.goRecord(db, 'class', 'stripe:address');
  const form = dj.widget('Compare side by side');
  await form.getByRole('combobox').first().click();
  await page.getByRole('option', { name: 'PostalAddress (schema.org)' }).click();
  await page.keyboard.press('Escape');
  await form.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(dj.widget('Comparison').locator('tbody tr', { hasText: 'city' })).toContainText('addressLocality');
});

test('every menu entry opens a page without errors', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  const entries = await dj.expression("($m := $read('config', 'widget', 'dj-sidenav').layout.expression ~> $eval; [$m.href, $m.children.href])");
  expect(entries).toContain('/page/Groups');
  for (const href of entries) {
    await page.goto(new URL(href, process.env.DJ_URL).toString());
    const content = href === '/page/Home' ? page.locator('.ob-cards a').first() : href === '/page/Backup' ? dj.widget('Sources and decisions') : href === '/page/Translate' ? page.getByTestId('fields').locator('tbody tr').first() : page.locator('section[data-widget="table"] tbody tr').first();
    await expect(content, href).toBeVisible();
    await expect(page.locator('[role="alert"]'), href).toHaveCount(0);
  }
  expect(failed).toEqual([]);
});

test('a source page lists its classes and the groups they are in', async ({ dj, page }) => {
  await dj.login();
  await dj.goRecord(db, 'source', 'bot');
  await expect(dj.widget('Classes').getByRole('row', { name: /^Storey/ })).toContainText('Level (RealEstateCore)');
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
});
