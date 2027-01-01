import { expect, test } from '@dashjoin/test';
import { call, link, removeTestSources, review, testDocument, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

const text = { type: 'string' };

test('an OpenAPI is exported with the terms of a vocabulary, approved links only unless asked', async ({ dj }) => {
  await dj.login();
  const name = word(dj);
  const space = `https://example.com/${name}#`;
  const rdf = (kind: string, id: string, more: object = {}) => ({ '@id': space + id, '@type': `http://www.w3.org/2002/07/owl#${kind}`, ...more });
  const domain = (id: string) => ({ 'http://www.w3.org/2000/01/rdf-schema#domain': { '@id': space + id } });
  // alpha is inherited from Base
  const vocabulary = await testDocument(dj, 'b', 'read-rdf', { '@graph': [
    rdf('Class', 'Base'), rdf('Class', name, { 'http://www.w3.org/2000/01/rdf-schema#subClassOf': { '@id': `${space}Base` } }), rdf('Class', 'Other'),
    rdf('DatatypeProperty', 'alpha', domain('Base')), rdf('DatatypeProperty', 'beta', domain(name)),
  ] }, space);
  const done = { type: 'object', 'x-jsonld-type': `${space}Other`, properties: { beta: text } };
  const doc = { openapi: '3.0.0', info: { title: name }, paths: {}, components: { schemas: {
    [name]: { type: 'object', properties: { alpha: text, beta: text, gamma: text } }, Done: done,
  } } };
  const source = await testDocument(dj, 'a', 'read-openapi', doc);
  await call(dj, 'suggest');
  const run = (suggested: boolean) => call(dj, 'export-openapi', { source, vocabulary, doc, suggested });

  // nobody has approved the link yet
  expect((await run(false)).openapi).toEqual(doc);

  const annotated = { ...doc.components.schemas[name], 'x-jsonld-type': space + name, 'x-jsonld-context': { alpha: `${space}alpha`, beta: `${space}beta` } };
  const expected = { ...doc, components: { schemas: { [name]: annotated, Done: done } } };
  expect((await run(true)).openapi).toEqual(expected);

  await review(dj, 'class_link', [link(`${source}:${name}`, `${vocabulary}:${name}`)], 'approved');
  const { openapi, rows } = await run(false);
  expect(openapi).toEqual(expected);
  expect(rows.every((r: any) => r.approved)).toBe(true);

  // the app reads its own export back
  const read = await call(dj, 'read-openapi', { doc: openapi, sources: [{ id: source }] });
  expect([read.class].flat().find((c: any) => c.name === name).same_as).toBe(space + name);
  expect([read.property].flat().find((p: any) => p.name === 'alpha').same_as).toBe(`${space}alpha`);

  await expect(call(dj, 'export-openapi', { source: 'zznope' })).rejects.toThrow(/Unknown source/);
});
