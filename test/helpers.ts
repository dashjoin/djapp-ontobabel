import type { Page } from '@playwright/test';
import type { Dashjoin } from '@dashjoin/test';

const db = 'postgres';

/** collects failed backend calls of a page; compare with [] at the end of the test */
export function failedCalls(page: Page): string[] {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/rest/') && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  return failed;
}

/**
 * A concept of its own with two structures that the rules match by name, so that tests never review the real matches.
 * The words are unique to the run: no structure of a real source can match them. Everything is deleted after the test.
 */
export async function testConcept(dj: Dashjoin) {
  const key = 'zztest' + dj.runId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const time = '2026-01-01T00:00:00.000Z';
  const meanings = ['alpha', 'beta', 'gamma'];
  const concept = { id: key, name: key };
  const source = { id: `${key}src`, title: `${key} source` };
  const structures = [`${source.id}:one`, `${source.id}:two`];
  const structureMatch = (s: string) => `${key}|${s}`;
  const fieldMatch = (s: string, m: string) => `${key}:${m}|${s}:${key}_${m}`;

  await dj.create(db, 'concept', key, { ...concept, type: 'entity', description: 'Test data', sort: 999 });
  for (const [i, m] of meanings.entries()) {
    await dj.create(db, 'concept_relation', `${key}:${m}`, { id: `${key}:${m}`, concept: key, name: m, target: 'Text', synonyms: key + m, sort: i + 1 });
  }
  await dj.create(db, 'source', source.id, { ...source, format: 'openapi', standing: 'application', loaded_at: time });
  for (const s of structures) {
    await dj.create(db, 'structure', s, { id: s, source: source.id, name: s.split(':')[1], kind: 'object', field_count: meanings.length, seen_at: time });
    dj.track(db, 'structure_match', structureMatch(s));
    for (const m of meanings) {
      const id = `${s}:${key}_${m}`;
      await dj.create(db, 'field', id, { id, source: source.id, structure: s, path: `${key}_${m}`, type: 'string', seen_at: time });
      dj.track(db, 'field_match', fieldMatch(s, m));
    }
  }
  return { key, concept, source, structures, meanings, structureMatch, fieldMatch };
}

/** all matches of a concept: id -> record */
export async function matches(dj: Dashjoin, table: 'structure_match' | 'field_match', concept: string): Promise<Record<string, any>> {
  const rows = await dj.expression(`[$all('${db}', '${table}')[$contains(id, '${concept}')]]`);
  return Object.fromEntries((rows ?? []).map((r: any) => [r.id, r]));
}
