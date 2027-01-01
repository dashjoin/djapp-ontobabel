import type { Page } from '@playwright/test';
import type { Dashjoin } from '@dashjoin/test';

export const db = 'postgres';

/** collects failed backend calls of a page; compare with [] at the end of the test */
export function failedCalls(page: Page): string[] {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/rest/') && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  return failed;
}

export const call = (dj: Dashjoin, name: string, args: object = {}) => dj.expression(`$call('${name}', $parseJson(${JSON.stringify(JSON.stringify(args))}))`);
export const rows = async (dj: Dashjoin, query: string, args: object = {}) => [(await dj.query(db, query, args as any)) ?? []].flat() as any[];
export const review = (dj: Dashjoin, table: string, ids: string[], status: string) => call(dj, 'review', { table, ids, status });
/** the id of a link: the smaller id comes first */
export const link = (a: string, b: string) => [a, b].sort((x, y) => (x < y ? -1 : 1)).join(' = ');
export const statusOf = async (dj: Dashjoin, table: 'class_link' | 'property_link', id: string) =>
  (await rows(dj, table === 'class_link' ? 'class-links' : 'property-links')).find((l) => l.link === id)?.status;

/** a word of this run with letters only: no class of a real source has it in its name */
export const word = (dj: Dashjoin) => 'zztest' + [...dj.runId.toLowerCase()].map((c) => (/[0-9]/.test(c) ? 'ghijklmnop'[+c] : c)).join('').replace(/[^a-z]/g, '') + 'x';

const created: string[] = [];

/** a source of its own publisher with one class. Properties: name or [name, description] */
export async function testSource(dj: Dashjoin, suffix: string, className: string, properties: (string | [string, string])[], description = 'Test data') {
  const id = word(dj) + suffix;
  const cls = `${id}:${className}`;
  created.push(id);
  const args = {
    publisher: JSON.stringify({ id, name: id }),
    source: JSON.stringify({ id, publisher: id, title: id, format: 'openapi', url: `https://example.com/${id}.json` }),
    classes: JSON.stringify([{ id: cls, name: className, description }]),
    properties: JSON.stringify(properties.map((p) => (typeof p === 'string' ? [p, ''] : p)).map(([name, text]) => ({ id: `${cls}:${name}`, class: cls, name, type: 'string', description: text }))),
  };
  await dj.expression(`$query('${db}', 'write-source', $parseJson(${JSON.stringify(JSON.stringify(args))}))`);
  return cls;
}

/** reads a document like the loader does, as a source of its own. Returns the prefix of its class ids */
export async function testDocument(dj: Dashjoin, suffix: string, reader: string, doc: object, namespace?: string) {
  const id = word(dj) + suffix;
  created.push(id);
  const args = { doc, url: `https://example.com/${id}.json`, sources: [{ id, publisher: id, namespace }] };
  await dj.expression(`($r := $call('${reader}', $parseJson(${JSON.stringify(JSON.stringify(args))}));
    $query('${db}', 'write-source', {'source': $string($r.source), 'publisher': $string($r.publisher), 'classes': $string([$r.class]), 'properties': $string([$r.property])}))`);
  return id;
}

/** removes the sources of the test and returns their ids */
export async function removeTestSources(dj: Dashjoin) {
  const ids = created.splice(0);
  for (const source of ids) await call(dj, 'remove-source', { source });
  return ids;
}
