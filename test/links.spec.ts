import { expect, test } from '@dashjoin/test';
import { call, db, link, removeTestSources, review, rows, statusOf, testSource, word } from './helpers';

test.afterEach(async ({ dj }) => removeTestSources(dj));

test('classes that mean the same end up in one group', async ({ dj }) => {
  await dj.login();
  const groups = await rows(dj, 'groups');
  const group = async (cls: string) => (await rows(dj, 'group-classes', { class: cls })).map((c) => c.id);
  // different names: found by shared properties, and by "a.k.a. storey" in a description
  expect(await group('stripe:address')).toEqual(expect.arrayContaining(['schema-org:PostalAddress', 'vcard:Address', 'paypal-orders:address_portable', 'rec:PostalAddress']));
  // the long variants of a class add nothing if its plain form fits as well
  expect(await group('stripe:address')).not.toContain('stripe:three_d_secure_standalone_resource_shipping_address');
  expect(await group('core-business-vocabulary:LegalEntity')).toContain('adyen-legal-entity-management:LegalEntityInfo');
  expect(await group('bot:Storey')).toContain('rec:Level');
  expect(await group('stripe:refund')).toEqual(expect.arrayContaining(['paypal-orders:refund', 'paypal-payments:refund']));
  // technical classes that every API has are not worth a link
  expect(groups.map((g) => g.name)).not.toContain('error');
  for (const g of groups) expect(g.sources, g.hub).toBeGreaterThanOrEqual(2);
});

test('the properties of an address are found under other names', async ({ dj }) => {
  await dj.login();
  const names = await rows(dj, 'property-names', { class: 'stripe:address' });
  const other = (name: string) => names.filter((n) => n.name === name).map((n) => n.other);
  expect(other('city')).toEqual(expect.arrayContaining(['admin_area_2', 'addressLocality', 'locality']));
  expect(other('postal_code')).toEqual(expect.arrayContaining(['postalCode', 'postal-code']));
  expect(other('state')).toContain('addressRegion');
});

test('a property that the hub lacks finds its partner elsewhere in the group', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const classes = [];
  for (const s of ['a', 'b', 'c']) classes.push(await testSource(dj, s, w, ['alpha', 'beta']));
  await call(dj, 'suggest');
  const links = (await rows(dj, 'class-links')).filter((l) => classes.includes(l.id1));
  const hub = classes.find((c) => links.every((l) => l.id1 === c || l.id2 === c))!;
  const [x, y] = classes.filter((c) => c !== hub);
  for (const c of [x, y]) await testSource(dj, c.split(':')[0].slice(-1), w, ['alpha', 'beta', 'gamma']);
  await testSource(dj, hub.split(':')[0].slice(-1), w, ['alpha', 'beta']);
  await call(dj, 'suggest');
  expect(await statusOf(dj, 'property_link', link(`${x}:gamma`, `${y}:gamma`))).toBe('suggested');
});

test('a group gets one hub and few links', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const classes = [];
  for (const s of ['a', 'b', 'c', 'd']) classes.push(await testSource(dj, s, w, ['alpha', 'beta']));
  await call(dj, 'suggest');
  const links = (await rows(dj, 'class-links')).filter((l) => classes.includes(l.id1));
  expect(links).toHaveLength(3);
  const hubs = classes.filter((c) => links.every((l) => l.id1 === c || l.id2 === c));
  expect(hubs).toHaveLength(1);
  expect((await rows(dj, 'groups')).find((g) => g.name === w)).toMatchObject({ hub: hubs[0], sources: 4, classes: 4, open: 3, approved: 0 });
});

test('approving classes approves their properties of the same name, taking it back opens them again', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', `${w}_beta`, 'gamma', ['delta', 'The hill or dale of this thing.']]);
  const b = await testSource(dj, 'b', w, ['alpha', 'beta', ['other', 'The gamma of this thing.'], ['third', 'A hill, dale, or moor.']]);
  await call(dj, 'suggest');
  const cls = link(a, b);
  const [alpha, beta, gamma] = [link(`${a}:alpha`, `${b}:alpha`), link(`${a}:${w}_beta`, `${b}:beta`), link(`${a}:gamma`, `${b}:other`)];
  // both descriptions list the same words
  expect(await statusOf(dj, 'property_link', link(`${a}:delta`, `${b}:third`))).toBe('suggested');
  for (const p of [alpha, beta, gamma]) expect(await statusOf(dj, 'property_link', p), p).toBe('suggested');

  await review(dj, 'class_link', [cls], 'approved');
  expect(await dj.read(db, 'class_link', cls)).toMatchObject({ status: 'approved', reviewed_by: expect.stringContaining('admin') });
  for (const p of [alpha, beta]) expect(await statusOf(dj, 'property_link', p), p).toBe('approved');
  // only described alike: a person has to look
  expect(await statusOf(dj, 'property_link', gamma)).toBe('suggested');

  await review(dj, 'class_link', [cls], 'suggested');
  expect(await statusOf(dj, 'class_link', cls)).toBe('suggested');
  expect(await statusOf(dj, 'property_link', alpha)).toBe('suggested');
});

test('a rejected link is not suggested again, the next best one is', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const classes = [];
  for (const s of ['a', 'b', 'c']) classes.push(await testSource(dj, s, w, ['alpha', 'beta']));
  await call(dj, 'suggest');
  const mine = async () => (await rows(dj, 'class-links')).filter((l) => classes.includes(l.id1));
  const first = (await mine())[0];
  await review(dj, 'class_link', [first.link], 'rejected');
  const after = await mine();
  expect(after.find((l) => l.link === first.link).status).toBe('rejected');
  // all three still come together over another link
  expect(await rows(dj, 'group-classes', { class: classes[0] })).toHaveLength(2);
});

test('approved names are recognised elsewhere', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', w, ['alpha', `${w}one`]);
  const b = await testSource(dj, 'b', w, ['alpha', `${w}two`]);
  const c = await testSource(dj, 'c', `${w}_other`, [`${w}one`]);
  const d = await testSource(dj, 'd', `${w}_other`, [`${w}two`]);
  await call(dj, 'suggest');
  const learned = link(`${c}:${w}one`, `${d}:${w}two`);
  expect(await statusOf(dj, 'property_link', learned)).toBeUndefined();
  await call(dj, 'link', { table: 'property_link', a: `${a}:${w}one`, b: `${b}:${w}two` });
  expect(await dj.read(db, 'property_link', learned)).toMatchObject({ status: 'suggested', reason: 'names linked before' });
});

test('links can be added by hand, doubtful requests are refused', async ({ dj }) => {
  await dj.login();
  const w = word(dj);
  const a = await testSource(dj, 'a', `${w}first`, ['alpha', 'gamma']);
  const b = await testSource(dj, 'b', `${w}second`, ['beta', 'gamma']);
  await call(dj, 'suggest');
  expect(await statusOf(dj, 'class_link', link(a, b))).toBeUndefined();
  await call(dj, 'link', { table: 'class_link', a: b, b: a });
  expect(await dj.read(db, 'class_link', link(a, b))).toMatchObject({ status: 'approved', reason: 'added by hand' });
  /* as on the review page, properties with the same name are approved, too, also after a rejection */
  const property = (name: string) => statusOf(dj, 'property_link', link(`${a}:${name}`, `${b}:${name}`));
  expect(await property('gamma')).toBe('approved');
  await review(dj, 'class_link', [link(a, b)], 'rejected');
  expect(await property('gamma')).not.toBe('approved');
  await call(dj, 'link', { table: 'class_link', a, b });
  expect(await statusOf(dj, 'class_link', link(a, b))).toBe('approved');
  expect(await property('gamma')).toBe('approved');
  await expect(call(dj, 'link', { table: 'class_link', a, b: a })).rejects.toThrow(/same as itself/);
  await expect(call(dj, 'link', { table: 'class_link', a, b: `${w}nothing` })).rejects.toThrow();
  await expect(call(dj, 'link', { table: 'source', a, b })).rejects.toThrow(/Unknown table/);
  await expect(review(dj, 'class_link', [link(a, b)], 'perhaps')).rejects.toThrow(/Unknown status/);
  await expect(review(dj, 'source', ['stripe'], 'approved')).rejects.toThrow(/Unknown table/);
});
