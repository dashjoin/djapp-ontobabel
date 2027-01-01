import { expect, test } from '@dashjoin/test';
import { call, db, link, removeTestSources, review, statusOf, testSource, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

/** what find-similar writes, without asking a model */
const similar = (dj: any, a: string, b: string, similarity: number) => {
  const [property1, property2] = link(a, b).split(' = ');
  return dj.expression(`$create('${db}', 'similar_property', $parseJson(${JSON.stringify(JSON.stringify({ id: link(a, b), property1, property2, similarity }))}))`);
};

test('similar descriptions become suggestions that only a person approves', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', 'beta', 'uno']);
  const b = await testSource(dj, 'b', w, ['alpha', 'beta', 'eins', 'eine']);
  const best = link(`${a}:uno`, `${b}:eins`);
  const second = link(`${a}:uno`, `${b}:eine`);
  const taken = link(`${a}:uno`, `${b}:alpha`);
  await similar(dj, `${a}:uno`, `${b}:eins`, 0.93);
  await similar(dj, `${a}:uno`, `${b}:eine`, 0.88);
  /* the most similar one, but it has a partner in the other class already */
  await similar(dj, `${a}:uno`, `${b}:alpha`, 0.99);
  await call(dj, 'suggest');
  expect(await dj.read(db, 'property_link', best)).toMatchObject({ status: 'suggested', score: 41, reason: 'similar description (93%)' });
  expect(await statusOf(dj, 'property_link', second)).toBeUndefined();
  expect(await statusOf(dj, 'property_link', taken)).toBeUndefined();

  await review(dj, 'class_link', [link(a, b)], 'approved');
  expect(await statusOf(dj, 'property_link', link(`${a}:alpha`, `${b}:alpha`))).toBe('approved');
  expect(await statusOf(dj, 'property_link', best)).toBe('suggested');

  await review(dj, 'property_link', [best], 'rejected');
  expect(await statusOf(dj, 'property_link', best)).toBe('rejected');
  expect(await statusOf(dj, 'property_link', second)).toBe('suggested');
});

test('the model finds the same thing under another name', async ({ dj, page }) => {
  test.setTimeout(120_000);
  await dj.login();
  const ollama = await dj.expression(`$try(function() { $exists($curl('GET', $read('config', 'dj-config', 'ollama').map.url & '/api/version').version) }, function($e) { false })`);
  test.skip(!ollama, 'Ollama is not running');
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', 'beta', ['tel', "The customer's phone number."], ['born', 'The day on which the customer was born.']]);
  const b = await testSource(dj, 'b', w, ['alpha', 'beta', ['handset', 'The phone number associated with the customer profile.']]);
  await call(dj, 'suggest');
  await dj.goPage('Review');
  await page.getByRole('button', { name: 'Compare descriptions' }).click();
  await expect(dj.toast()).toContainText(/new descriptions read/, { timeout: 90_000 });
  expect(await statusOf(dj, 'property_link', link(`${a}:tel`, `${b}:handset`))).toBe('suggested');
  expect(await statusOf(dj, 'property_link', link(`${a}:born`, `${b}:handset`))).toBeUndefined();
});
