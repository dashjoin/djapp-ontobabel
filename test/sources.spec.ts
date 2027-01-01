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
  // one of each kind: OpenAPI, an ontology, a SHACL profile, and a file with two ontologies. The others work alike
  await call(dj, 'load', { sources: ['paypal-orders', 'vcard', 'core-person-vocabulary', 'brick'] });
  const now = await time();
  for (const id of ['paypal-orders', 'vcard', 'core-person-vocabulary', 'brick', 'rec']) expect(now[id] > old[id], id).toBe(true);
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

test('publisher, title and descriptions come from the file', async ({ dj }) => {
  await dj.login();
  const read = (reader: string, url: string) => dj.expression(`$call('${reader}', {'doc': $openJson('${url}'), 'url': '${url}', 'sources': []}).{'source': source, 'publisher': publisher, 'level': property[name = 'adminUnitL1'].description}`);
  // the file says github.com is its contact, but the API is Adyen's
  expect(await read('read-openapi', 'https://raw.githubusercontent.com/Adyen/adyen-openapi/main/json/DisputeService-v30.json')).toMatchObject({ source: { id: 'adyen-disputes' }, publisher: { name: 'Adyen' } });
  const eu = await read('read-shacl', 'https://raw.githubusercontent.com/SEMICeu/Core-Person-Vocabulary/master/releases/2.1.2/shacl/core-person-ap-SHACL.jsonld');
  expect(eu).toMatchObject({ source: { id: 'core-person-vocabulary', version: '2.1.2' }, level: expect.stringMatching(/^The name of the uppermost level/) });
});

test('only web addresses of known formats can be added', async ({ dj }) => {
  await dj.login();
  const before = Object.keys(await counts(dj));
  await expect(call(dj, 'load', { urls: ['ftp://example.com/x.json'] })).rejects.toThrow(/Not a web address/);
  await expect(call(dj, 'load', { urls: ['https://raw.githubusercontent.com/schemaorg/schemaorg/main/package.json'] })).rejects.toThrow();
  expect(Object.keys(await counts(dj))).toEqual(before);
});

test('a file that cannot be loaded does not stop the others', async ({ dj }) => {
  test.setTimeout(90_000);
  await dj.login();
  const before = await counts(dj);
  const url = (await dj.read(db, 'source', 'bot')).url;
  expect(await call(dj, 'load', { urls: ['https://example.com/missing.json', url] })).toMatch(/^1 loaded: bot\. Not loaded: https:\/\/example\.com\/missing\.json \(.*404.*\)$/);
  expect(await counts(dj)).toEqual(before);
});

test('an ontology added in git without a namespace gets the main one of its file', async ({ dj }) => {
  await dj.login();
  const cls = (iri: string) => ({ '@id': iri, '@type': ['http://www.w3.org/2002/07/owl#Class'] });
  const doc = [cls('https://example.com/main#A'), cls('https://example.com/main#B'), cls('https://example.com/other#C')];
  const r = await call(dj, 'read-rdf', { doc, url: 'https://example.com/main.jsonld', sources: [{ id: 'zzmain' }] });
  expect([r].flat()).toHaveLength(1);
  expect([r].flat()[0].source).toMatchObject({ id: 'zzmain', namespace: 'https://example.com/main#' });
});

test('technical twins of fields are left out', async ({ dj }) => {
  await dj.login();
  const text = { type: 'string' };
  const doc = { openapi: '3.0.0', info: { title: 'Twins', version: '1' }, components: { schemas: { Thing: { type: 'object', properties: { title: text, _title: text, _alone: text } } } } };
  const r = await call(dj, 'read-openapi', { doc, url: 'https://example.com/twins.json', sources: [] });
  expect(r.property.map((p: any) => p.name)).toEqual(['title', '_alone']);
});
