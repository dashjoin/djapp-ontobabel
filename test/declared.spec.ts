import { expect, test } from '@dashjoin/test';
import { call, db, link, removeTestSources, review, rows, statusOf, testDocument, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

/** an OpenAPI whose class and properties are annotated with terms of an ontology */
const api = (name: string, type: string, context: object, properties: string[]) => ({
  openapi: '3.0.0', info: { title: name },
  components: { schemas: { [name]: { 'x-jsonld-type': type, 'x-jsonld-context': context, properties: Object.fromEntries(properties.map((p) => [p, { type: 'string' }])) } } },
});

test('links that the ontologies state are taken over without review', async ({ dj }) => {
  await dj.login();
  // skos:exactMatch and owl:equivalentProperty
  expect(await dj.read(db, 'class_link', link('gs1:PostalAddress', 'schema-org:PostalAddress'))).toMatchObject({ status: 'declared', reason: expect.stringContaining('declared by GS1') });
  expect(await statusOf(dj, 'property_link', link('gs1:PostalAddress:addressRegion', 'vcard:Address:region'))).toBe('declared');
  expect(await statusOf(dj, 'property_link', link('brick:Entity:hasLocation', 'rec:Asset:locatedIn'))).toBe('declared');
  // one statement about telephone is no reason to link it with every class that has one
  expect(await statusOf(dj, 'property_link', link('gs1:ContactPoint:telephone', 'schema-org:Place:telephone'))).toBeUndefined();
  // the EU vocabularies describe the same class
  expect(await dj.read(db, 'class_link', link('core-person-vocabulary:Address', 'core-business-vocabulary:Address'))).toMatchObject({ status: 'declared', reason: 'same IRI' });
});

test('the annotations of an OpenAPI become links, and a person can reject them', async ({ dj }) => {
  await dj.login();
  const name = word(dj);
  const id = await testDocument(dj, 'a', 'read-openapi', api(name, 's:Person', { s: 'https://schema.org/', given: 's:givenName', last: { '@id': 's:familyName' }, key: '@id' }, ['given', 'last', 'key', 'other']));
  await call(dj, 'suggest');
  const cls = link(`${id}:${name}`, 'schema-org:Person');
  const given = link(`${id}:${name}:given`, 'schema-org:Person:givenName');
  expect(await statusOf(dj, 'class_link', cls)).toBe('declared');
  expect(await statusOf(dj, 'property_link', given)).toBe('declared');
  expect(await statusOf(dj, 'property_link', link(`${id}:${name}:last`, 'schema-org:Person:familyName'))).toBe('declared');
  // the file repeats them, so the backup doesn't
  expect((await call(dj, 'compare-decisions')).lines.filter((l: string) => l.includes('_link')).join()).not.toContain(name);

  await review(dj, 'class_link', [cls], 'rejected');
  expect(await statusOf(dj, 'class_link', cls)).toBe('rejected');
  await review(dj, 'class_link', [cls], 'suggested');
  expect(await statusOf(dj, 'class_link', cls)).toBe('declared');
});

test('a Thing Description is linked to the classes it names', async ({ dj }) => {
  await dj.login();
  const title = word(dj);
  const id = await testDocument(dj, 'a', 'read-wot', {
    '@context': ['https://www.w3.org/2022/wot/td/v1.1', { brick: 'https://brickschema.org/schema/Brick#' }], title, '@type': ['Thing', 'brick:Temperature_Sensor'],
    properties: { temp: { type: 'number', '@type': 'brick:value' } }, actions: { reset: {} }, events: { hot: {} },
  });
  await call(dj, 'suggest');
  expect(await statusOf(dj, 'class_link', link(`${id}:${title}`, 'brick:Temperature_Sensor'))).toBe('declared');
  const names = (await rows(dj, 'property-names', { class: `${id}:${title}` })).filter((p) => !p.inherited).map((p) => [p.name, p.type]);
  expect(names).toEqual(expect.arrayContaining([['temp', 'number'], ['reset', 'action'], ['hot', 'event']]));
});

test('real devices are linked to Brick, and their readings to each other', async ({ dj }) => {
  await dj.login();
  const pir = 'mclimate-pir-mini:MClimate_PIR_mini', elsys = 'elsys-ers-display-co2-lite:ELSYS_ERS_Display_CO2_Lite';
  expect(await statusOf(dj, 'class_link', link(pir, 'brick:Sensor_Equipment'))).toBe('declared');
  expect(await statusOf(dj, 'class_link', link(elsys, 'brick:Sensor_Equipment'))).toBe('declared');
  // the maker is the publisher, not the host of the file
  expect((await dj.read(db, 'source', 'mclimate-pir-mini')).publisher).toBe('mclimate');
  // vdd is described as battery voltage
  expect(await statusOf(dj, 'property_link', link(`${elsys}:vdd`, `${pir}:batteryVoltage`))).toBeDefined();
});

test('a declared link appears once the other source is loaded', async ({ dj }) => {
  await dj.login();
  const name = word(dj);
  const space = `https://example.com/${name}#`;
  const a = await testDocument(dj, 'a', 'read-openapi', api(`${name}one`, `${space}Target`, { '@vocab': space }, ['alpha']));
  await call(dj, 'suggest');
  const before = await rows(dj, 'class-links');
  expect(before.filter((l) => l.id1.startsWith(a) || l.id2.startsWith(a))).toEqual([]);
  const b = await testDocument(dj, 'b', 'read-rdf', { '@graph': [
    { '@id': `${space}Target`, '@type': 'http://www.w3.org/2002/07/owl#Class' },
    { '@id': `${space}alpha`, '@type': 'http://www.w3.org/2002/07/owl#DatatypeProperty', 'http://www.w3.org/2000/01/rdf-schema#domain': { '@id': `${space}Target` } },
  ] }, space);
  await call(dj, 'suggest');
  const target = (await rows(dj, 'source-classes', { source: b })).map((c) => c.id);
  expect(target).toHaveLength(1);
  expect(await statusOf(dj, 'class_link', link(`${a}:${name}one`, target[0]))).toBe('declared');
  const alpha = link(`${a}:${name}one:alpha`, `${target[0]}:alpha`);
  expect(await statusOf(dj, 'property_link', alpha)).toBe('declared');
  // without the annotation, the link is gone
  await testDocument(dj, 'a', 'read-openapi', api(`${name}one`, `${space}Other`, {}, ['alpha']));
  await call(dj, 'suggest');
  expect(await statusOf(dj, 'class_link', link(`${a}:${name}one`, target[0]))).not.toBe('declared');
  expect(await statusOf(dj, 'property_link', alpha)).not.toBe('declared');
});
