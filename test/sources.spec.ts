import { expect, test } from '@dashjoin/test';
import { call, db, removeTestSources, rows, testSource, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

const decisions = async (dj: any) => (await call(dj, 'compare-decisions')).lines;
const counts = async (dj: any) => Object.fromEntries((await rows(dj, 'source-stats')).map((s) => [s.id, [s.title, s.publisher, s.classes, s.properties]]));

test('loading again refreshes the sources and keeps titles and decisions', async ({ dj }) => {
  test.setTimeout(90_000);
  await dj.login();
  const [before, decided] = [await counts(dj), await decisions(dj)];
  const time = async () => Object.fromEntries((await rows(dj, 'source-stats')).map((s) => [s.id, s.loaded]));
  const old = await time();
  // one of each kind: OpenAPI, an ontology, and a file with two ontologies. The others work alike
  await call(dj, 'load', { sources: ['paypal-orders', 'vcard', 'brick'] });
  const now = await time();
  for (const id of ['paypal-orders', 'vcard', 'brick', 'rec']) expect(now[id] > old[id], id).toBe(true);
  expect(now.stripe).toBe(old.stripe);
  const after = await counts(dj);
  for (const id of Object.keys(before)) {
    expect(after[id].slice(0, 2), id).toEqual(before[id].slice(0, 2));
    expect(after[id][2], id).toBeGreaterThan(0);
  }
  expect(await decisions(dj)).toEqual(decided);
});

test('a class that is gone from the file is gone from the app', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const old = await testSource(dj, 'a', `${w}old`, ['alpha']);
  const current = await testSource(dj, 'a', `${w}new`, ['alpha']);
  const classes = (await rows(dj, 'source-classes', { source: `${w}a` })).map((c) => c.id);
  expect(classes).toEqual([current]);
  expect(await dj.expression(`$count($all('${db}', 'property')[class = '${old}'])`)).toBe(0);
});

test('only web addresses of known formats can be added', async ({ dj }) => {
  await dj.login();
  const before = Object.keys(await counts(dj));
  await expect(call(dj, 'load', { urls: ['ftp://example.com/x.json'] })).rejects.toThrow(/Not a web address/);
  await expect(call(dj, 'load', { urls: ['https://raw.githubusercontent.com/schemaorg/schemaorg/main/package.json'] })).rejects.toThrow();
  expect(Object.keys(await counts(dj))).toEqual(before);
});
