import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { check, parseTable, report } from './check.mjs';

const root = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
const today = new Date('2027-01-15T12:00:00Z');

/* five small APIs. Class Address with city, zip; class Person with name */
const api = (extra = {}) => ({
  openapi: '3.0.0', info: { title: 'Test', version: '1', license: { name: 'MIT' } },
  components: { schemas: { Address: { type: 'object', properties: { city: { type: 'string' }, zip: { type: 'string' } } }, Person: { type: 'object', properties: { name: { type: 'string' } } }, ...extra } },
});
const ids = ['a', 'b', 'c', 'd', 'e'];
const docs = Object.fromEntries(ids.map((id) => [`https://example.com/${id}.json`, api()]));
const getDocument = async (url) => {
  if (!docs[url]) throw new Error('the server answers 404');
  return docs[url];
};
const source = (id, more = {}) => [`model/source/${id}.json`, JSON.stringify({ ID: id, url: `https://example.com/${id}.json`, ...more })];
const HEAD = 'subject_id\tpredicate_id\tpredicate_modifier\tobject_id\tmapping_justification\tauthor_label\tsubject_type\tmapping_date\tcomment';
const row = (a, b, { not = '', type = a.split(':').length > 2 ? 'rdf property' : 'rdfs class', by = 'jo', date = '2027-01-14', comment = '', predicate = 'skos:exactMatch', why = 'semapv:ManualMappingCuration' } = {}) =>
  [a, predicate, not, b, why, by, type, date, comment].join('\t');
const links = (pair, ...rows) => [
  [`model/links/${pair}.json`, JSON.stringify({ ID: pair, 'string-pointer': 'sssom.tsv' })],
  [`model/links/${pair}.sssom.tsv`, ['#curie_map:', HEAD, ...rows, ''].join('\n')],
];
const before = ids.map((id) => source(id));
const run = (change, base = before) => check({ head: new Map([...base, ...change]), base: new Map(base), root, getDocument, today });
const errors = (r) => r.problems.filter((p) => p.level === 'error').map((p) => `${p.file.split('/').pop()}:${p.line} ${p.text}`);
/** exactly one error, with this text */
const only = (r, text) => { const e = errors(r); assert.equal(e.length, 1, e.join('\n')); assert.match(e[0], text); };

test('nothing changed', async () => {
  const r = await run([]);
  assert.equal(r.summary, null);
  assert.match(report(r), /No source, publisher or link file has changed/);
});

test('good links pass and show their effect', async () => {
  const r = await run(links('a--b', row('b:Address', 'a:Address', { date: '', comment: '' }), row('a:Address:zip', 'b:Address:city', { not: 'Not' })));
  assert.deepEqual(r.problems, []);
  assert.match(report(r), /are fine/);
  assert.match(report(r), /1 the same, 1 different/);
  assert.match(report(r), /New group of 2/);
});

test('a link that joins two groups is pointed out', async () => {
  const base = [...before, ...links('a--b', row('a:Address', 'b:Address')), ...links('c--d', row('c:Address', 'd:Address'))];
  const r = await run(links('b--c', row('b:Address', 'c:Address')), base);
  assert.deepEqual(r.problems, []);
  assert.match(report(r), /Joins 2 groups\*\* into one of 4 classes/);
});

test('contradictions are found, also across files', async () => {
  const base = [...before, ...links('a--b', row('a:Address', 'b:Address')), ...links('b--c', row('b:Address', 'c:Address'))];
  only(await run(links('a--c', row('a:Address', 'c:Address', { not: 'Not' })), base), /a--c.sssom.tsv:3 Contradiction/);
  only(await run(links('a--b', row('a:Address', 'b:Address'), row('b:Address', 'a:Address', { not: 'Not' }))), /:4 Contradicts line 3/);
  only(await run(links('a--b', row('a:Address', 'b:Address'), row('b:Address', 'a:Address'))), /:4 Repeats line 3/);
});

test('mistakes in a link are named with their line', async () => {
  const one = (a, b, more) => run(links('a--b', row('a:Person', 'b:Person'), row(a, b, more)));
  only(await one('a:Address', 'b:Adress'), /:4 b has no class b:Adress$/);
  only(await one('a:Address', 'b:address'), /Did you mean b:Address\?/);
  only(await one('a:Address:city', 'b:Address:city', { type: 'rdfs class' }).then((r) => ({ ...r, problems: r.problems.slice(0, 1) })), /but a property: correct subject_type/);
  only(await one('a:Address', 'c:Address'), /Belongs into a--c.sssom.tsv/);
  only(await one('a:Address', 'a:Address'), /same as itself/);
  only(await one('a:Address', 'b:Address', { predicate: 'skos:broadMatch' }), /skos:exactMatch/);
  only(await one('a:Address', 'b:Address', { why: 'semapv:LexicalMatching' }), /only decisions of people/);
  only(await one('a:Address', 'b:Address', { not: 'not' }), /empty or Not/);
  only(await one('a:Address', 'b:Address', { by: '' }), /author_label is missing/);
  only(await one('a:Address', 'b:Address', { by: 'jo@example.com' }), /email address/);
  only(await one('a:Address', 'b:Address', { date: '2027-02-30' }), /has to be a day/);
  only(await one('a:Address', 'b:Address', { date: '2027-02-01' }), /in the future/);
  only(await one('a:Address', 'b:Address', { type: 'owl class' }), /subject_type has to be/);
});

test('broken tables', async () => {
  const [json, [file]] = links('a--b');
  only(await run([json, [file, [HEAD, 'a:Address skos:exactMatch b:Address'].join('\n')]]), /:2 1 cells instead of 9/);
  only(await run([json, [file, 'subject_id,object_id\n']]), /Missing columns/);
  only(await run([json, [file, [HEAD, row('a:Address', 'b:Address', { comment: '"open' })].join('\n')]]).then((r) => ({ ...r, problems: r.problems.filter((p) => /quoted/.test(p.text)) })), /not closed/);
  only(await run([[file, [HEAD, row('a:Address', 'b:Address')].join('\n')]]), /\.json file next to it is missing/);
  only(await run([json]), /table a--b.sssom.tsv is missing/);
});

test('quoted cells', () => {
  const { rows } = parseTable('#note\nx\ty\n"a ""b""\n\tc"\td\r\n\ne\t\n');
  assert.deepEqual(rows, [{ line: 2, cells: ['x', 'y'] }, { line: 3, cells: ['a "b"\n\tc', 'd'] }, { line: 6, cells: ['e', ''] }]);
});

test('a new source', async () => {
  docs['https://example.com/new.json'] = api();
  docs['https://example.com/free.json'] = { ...api(), info: { title: 'No license', version: '1' } };
  docs['https://example.com/empty.json'] = { ...api(), components: { schemas: {} } };
  docs['https://example.com/page.json'] = { hello: 'world' };
  const good = await run([source('new')]);
  assert.deepEqual(good.problems, []);
  assert.match(report(good), /New source <code>new<\/code>.*2 classes, 3 properties, license <code>MIT<\/code>/);
  only(await run([source('free')]), /states a license/);
  assert.deepEqual(errors(await run([source('free', { license: 'not stated' })])), []);
  only(await run([source('empty')]), /no classes found|Cannot load/);
  only(await run([source('page')]), /Cannot load the source: Neither OpenAPI/);
  only(await run([source('gone')]), /Cannot load the source: the server answers 404/);
  only(await run([source('new', { url: 'http://example.com/new.json' })]), /https:\/\//);
  only(await run([source('new', { url: 'file:upload/x.json' })]), /https:\/\//);
  only(await run([source('new', { url: 'https://example.com/a.json' })]), /same address/);
  only(await run([source('new', { token: 'x' })]), /Unknown field token/);
  only(await run([['model/source/new.json', JSON.stringify({ ID: 'other', url: 'https://example.com/new.json' })]]).then((r) => ({ ...r, problems: r.problems.filter((p) => /ID has/.test(p.text)) })), /ID has to be "new"/);
  only(await run([['model/source/new.json', '{']]), /Not valid JSON/);
});

test('what was wrong before does not block others', async () => {
  const base = [...before, source('dead'), ...links('a--b', row('a:Gone', 'b:Address'))];
  const r = await run([source('new')], base);
  assert.deepEqual(errors(r), []);
  assert.equal(r.problems.filter((p) => p.level === 'warning').length, 2);
  /* nor does an old link in a table that gets a new line */
  assert.deepEqual(errors(await run(links('a--b', row('a:Gone', 'b:Address'), row('a:Person', 'b:Person')), base)), []);
});

test('a source with links cannot just be removed', async () => {
  const base = new Map([...before, ...links('a--b', row('a:Address', 'b:Address'))]);
  const head = new Map(base);
  head.delete('model/source/b.json');
  only(await check({ head, base, root, getDocument, today }), /There is no source b/);
});

test('links that the sources declare count too', async () => {
  docs['https://example.com/f.json'] = api({ Place: { type: 'object', 'x-jsonld-type': 'https://example.com/onto#Place', properties: { name: { type: 'string' } } } });
  docs['https://example.com/onto.json'] = [
    { '@id': 'https://example.com/onto#Place', '@type': ['http://www.w3.org/2002/07/owl#Class'] },
    { '@id': 'https://example.com/onto#Town', '@type': ['http://www.w3.org/2002/07/owl#Class'] },
  ];
  const base = [...before, source('f'), source('onto')];
  const r = await run(links('a--onto', row('a:Address', 'onto:Place')), base);
  assert.deepEqual(errors(r), []);
  assert.match(report(r), /Adds <code>a:Address<\/code> to a group of 2/);
});

test('texts from a pull request are never markup', async () => {
  docs['https://example.com/x.json'] = { ...api(), info: { title: '<img src=x> | [a](http://b) `c`', version: '1', license: { name: 'MIT' } } };
  const text = report(await run([source('x')]));
  assert.doesNotMatch(text, /<img|\[a\]|`c`/);
});
