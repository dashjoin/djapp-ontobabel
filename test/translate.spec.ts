import { expect, test } from '@dashjoin/test';
import { call, db, failedCalls, link, removeTestSources, review, word } from './helpers';

const created: string[] = [];
test.afterEach(async ({ dj }) => {
  await removeTestSources(dj);
  for (const source of created.splice(0)) await call(dj, 'remove-source', { source });
});

type P = { name: string; type?: string; description?: string; required?: boolean; targets?: string };
/** a source with several classes, with full control over the properties */
async function source(dj: any, suffix: string, classes: Record<string, P[]>) {
  const id = word(dj) + suffix;
  created.push(id);
  const args = {
    publisher: JSON.stringify({ id, name: id }),
    source: JSON.stringify({ id, publisher: id, title: id, format: 'openapi', url: `https://example.com/${id}.json` }),
    classes: JSON.stringify(Object.keys(classes).map((name) => ({ id: `${id}:${name}`, name }))),
    properties: JSON.stringify(Object.entries(classes).flatMap(([c, ps]) => ps.map((p) => ({ type: 'string', ...p, targets: p.targets && `${id}:${p.targets}`, id: `${id}:${c}:${p.name}`, class: `${id}:${c}` })))),
  };
  await dj.expression(`$query('${db}', 'write-source', $parseJson(${JSON.stringify(JSON.stringify(args))}))`);
  return id;
}
const approve = (dj: any, table: string, a: string, b: string) => call(dj, 'link', { table, a, b });
/** the mapping that people copy has to give the same result as the page shows */
const sameAsMapping = async (dj: any, r: any, record: object) =>
  expect(await dj.expression(`$eval(${JSON.stringify(r.mapping)}, $parseJson(${JSON.stringify(JSON.stringify(record))}))`)).toEqual(r.result);
const rowOf = (r: any, field: string) => [r.rows].flat().find((x: any) => x.field === field);

test('a record is translated, with its dates, lists and nested objects', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await source(dj, 'a', {
    [`${w}thing`]: [
      { name: 'id' }, { name: 'made', type: 'integer', description: 'Seconds since the Unix epoch.' }, { name: 'count', type: 'integer' }, { name: 'home', type: 'reference', targets: `${w}place` },
      { name: 'stops', type: 'array', targets: `${w}place` }, { name: 'tag' }, { name: 'colors', type: 'array' }, { name: 'amount', type: 'integer', description: 'In cents.' }, { name: 'secret' },
    ],
    [`${w}place`]: [{ name: 'town' }, { name: 'zip' }],
  });
  const b = await source(dj, 'b', {
    [`${w}Thing`]: [
      { name: 'made', description: 'RFC 3339 timestamp' }, { name: 'count' }, { name: 'home', type: 'reference', targets: `${w}Place` }, { name: 'stops', type: 'array', targets: `${w}Place` },
      { name: 'tag', type: 'array' }, { name: 'colors' }, { name: 'amount', type: 'number', description: 'Decimal.' }, { name: 'owner', required: true },
    ],
    [`${w}Place`]: [{ name: 'town' }, { name: 'zip' }],
  });
  const [thing, Thing, place, Place] = [`${a}:${w}thing`, `${b}:${w}Thing`, `${a}:${w}place`, `${b}:${w}Place`];
  await call(dj, 'suggest');
  await approve(dj, 'class_link', thing, Thing);
  await approve(dj, 'class_link', place, Place);
  const record = { id: 'x1', made: 1767225600, count: 3, home: { town: 'Ulm', zip: '1' }, stops: [{ town: 'Bonn' }, { zip: '2' }], tag: 'new', colors: ['one'], amount: 500, secret: 's', unknown: 1, empty: null };
  const r = await call(dj, 'translate', { from: thing, to: Thing, record });
  expect(r.result).toEqual({ made: '2026-01-01T00:00:00.000Z', count: '3', home: { town: 'Ulm', zip: '1' }, stops: [{ town: 'Bonn' }, { zip: '2' }], tag: ['new'], colors: 'one' });
  await sameAsMapping(dj, r, record);
  expect(rowOf(r, 'made')).toMatchObject({ to: 'made', status: 'converted', approved: true });
  expect(rowOf(r, 'home.town')).toMatchObject({ to: 'home.town', status: 'copied' });
  /* cents are not taken for whole units */
  expect(rowOf(r, 'amount')).toMatchObject({ to: 'amount', status: 'open' });
  expect(rowOf(r, 'secret')).toMatchObject({ status: 'gap' });
  expect(rowOf(r, 'unknown')).toMatchObject({ status: 'gap', note: 'Not a field of this class' });
  expect(rowOf(r, 'empty')).toBeUndefined();
  expect([r.rows].flat()).toContainEqual(expect.objectContaining({ to: 'owner', status: 'missing' }));

  const back = await call(dj, 'translate', { from: Thing, to: thing, record: { made: '2026-01-01T00:00:00Z', count: '3', colors: 'one', stops: [{ town: 'Bonn' }] } });
  expect(back.result).toEqual({ made: 1767225600, count: 3, colors: ['one'], stops: [{ town: 'Bonn' }] });
  await sameAsMapping(dj, back, { made: '2026-01-01T00:00:00Z', count: '3', colors: 'one', stops: [{ town: 'Bonn' }] });
  await expect(call(dj, 'translate', { from: thing, to: Thing, record: [1] })).rejects.toThrow(/Paste one record/);
});

test('links that only rest on similar descriptions count once they are approved', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await source(dj, 'a', { [w]: ['alpha', 'beta', 'uno'].map((name) => ({ name })) });
  const b = await source(dj, 'b', { [w]: ['alpha', 'beta', 'eins'].map((name) => ({ name })) });
  const [uno, eins] = [`${a}:${w}:uno`, `${b}:${w}:eins`];
  const [property1, property2] = link(uno, eins).split(' = ');
  /* what find-similar writes, without asking a model */
  await dj.expression(`$create('${db}', 'similar_property', $parseJson(${JSON.stringify(JSON.stringify({ id: link(uno, eins), property1, property2, similarity: 0.93 }))}))`);
  await call(dj, 'suggest');
  expect(await dj.read(db, 'property_link', link(uno, eins))).toMatchObject({ status: 'suggested' });
  const args = { from: `${a}:${w}`, to: `${b}:${w}`, record: { alpha: 'x', uno: 'y' } };
  expect((await call(dj, 'translate', args)).result).toEqual({ alpha: 'x' });
  await review(dj, 'property_link', [link(uno, eins)], 'approved');
  expect((await call(dj, 'translate', args)).result).toEqual({ alpha: 'x', eins: 'y' });
});

test('field names cannot put code into the mapping', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const names = ['a-b', 'x"y', 'back\\slash', 'tick`&$error("run")&`'];
  const a = await source(dj, 'a', { [w]: names.map((name) => ({ name })) });
  const b = await source(dj, 'b', { [w]: names.map((name) => ({ name })) });
  await call(dj, 'suggest');
  for (const n of names) if ((await dj.expression(`$count($all('${db}', 'property_link')[id = $parseJson(${JSON.stringify(JSON.stringify(link(`${a}:${w}:${n}`, `${b}:${w}:${n}`)))})])`)) === 0) await approve(dj, 'property_link', `${a}:${w}:${n}`, `${b}:${w}:${n}`);
  const record = Object.fromEntries(names.map((n) => [n, n]));
  const r = await call(dj, 'translate', { from: `${a}:${w}`, to: `${b}:${w}`, record });
  expect(r.result).toEqual({ 'a-b': 'a-b', 'x"y': 'x"y', 'back\\slash': 'back\\slash' });
  expect(r.mapping).not.toContain('$error');
  await sameAsMapping(dj, r, record);
});

test('the page translates an example while you type', async ({ dj, page }) => {
  const failed = failedCalls(page);
  await dj.login();
  await dj.goPage('Translate');
  const output = page.getByTestId('output');
  await expect(output).toContainText('"admin_area_2": "Berlin"');
  await expect(page.getByTestId('summary')).toContainText('fields translated');
  const record = page.getByRole('textbox', { name: 'Record' });
  await record.fill('{"city": "Ulm", "planet": "Earth"}');
  await expect(output).toContainText('"admin_area_2": "Ulm"');
  await expect(page.getByTestId('fields')).toContainText('Not a field of this class');
  await page.getByRole('button', { name: 'JSONata mapping' }).click();
  await expect(output).toContainText('"admin_area_2": city');
  await page.getByRole('button', { name: 'Result' }).click();
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(output).toContainText('"city": "Ulm"');
  await record.fill('{"city": ');
  await expect(page.getByRole('status').filter({ hasText: 'not valid JSON' })).toBeVisible();
  expect(failed).toEqual([]);
});
