/* Loads sources with the app's own readers in model/dj-function, so that the check and the app agree on what a source contains */
import fs from 'node:fs';
import path from 'node:path';
import jsonata from 'jsonata';
import { load as parseYaml } from 'js-yaml';

const LIMIT = 50e6;
const list = (v) => (v === undefined || v === null ? [] : [v].flat());

/** the file behind a web address, as an object */
export async function fetchDocument(url) {
  let error;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`the server answers ${r.status}`);
      if (+(r.headers.get('content-length') ?? 0) > LIMIT) throw new Error('the file is larger than 50 MB');
      const text = await r.text();
      if (text.length > LIMIT) throw new Error('the file is larger than 50 MB');
      return /\.ya?ml$/.test(url) ? parseYaml(text) : JSON.parse(text);
    } catch (e) {
      error = e;
      if (e instanceof SyntaxError || e.name === 'YAMLException') break;
      await new Promise((done) => setTimeout(done, 1000 * (attempt + 1)));
    }
  }
  throw new Error(error.cause?.message ?? error.message);
}

/** reads all sources: id -> {source, classes, properties} or {error}. Sources with the same address are read together */
export async function loadSources(sources, root, getDocument = fetchDocument) {
  const code = (name) => fs.readFileSync(path.join(root, 'model/dj-function', `${name}.expression.jsonata`), 'utf8');
  /* which reader fits is decided by the app's load function */
  const load = code('load');
  const from = load.indexOf('$reader := ');
  const to = load.indexOf('/* a file can hold');
  if (from < 0 || to < from) throw new Error('load.expression.jsonata has changed: cannot find how it chooses the reader');
  const choose = `(${load.slice(from, to)} $reader)`;

  const byUrl = Map.groupBy ? Map.groupBy(sources, (s) => s.url) : sources.reduce((m, s) => m.set(s.url, [...(m.get(s.url) ?? []), s]), new Map());
  const result = new Map();
  await Promise.all([...byUrl].map(async ([url, rows]) => {
    try {
      const doc = await getDocument(url);
      const e = jsonata(choose);
      e.assign('doc', doc);
      e.assign('url', url);
      const reader = await e.evaluate({});
      const read = list(await jsonata(code(`read-${reader}`)).evaluate({ doc, url, sources: rows.map((r) => ({ ...r, id: r.ID })) }));
      for (const r of read) result.set(r.source.id, { source: r.source, classes: list(r.class), properties: list(r.property) });
      for (const r of rows) if (!result.get(r.ID)?.classes.length) result.set(r.ID, { error: 'no classes found in the file' });
    } catch (e) {
      for (const r of rows) result.set(r.ID, { error: e.message ?? String(e) });
    }
  }));
  return result;
}

/** http or https, with or without www: it is the same IRI */
const iriKey = (iri) => iri.replace(/^https?:\/\/(www\.)?/, '');

/** links between classes that the files themselves state, like the query declare-class-links */
export function declaredLinks(loaded) {
  const classes = [...loaded].flatMap(([source, s]) => (s.classes ?? []).map((c) => ({ ...c, source }))).sort((a, b) => (a.id < b.id ? -1 : 1));
  const target = new Map();
  for (const c of classes) if (c.iri && !target.has(iriKey(c.iri))) target.set(iriKey(c.iri), c);
  const links = new Map();
  for (const c of classes)
    for (const iri of [c.iri, ...(c.same_as ?? '').split(' ')].filter(Boolean)) {
      const t = target.get(iriKey(iri));
      if (t && t.source !== c.source) links.set(linkId(c.id, t.id), [c.id, t.id].sort());
    }
  return links;
}

export const linkId = (a, b) => (a < b ? `${a} = ${b}` : `${b} = ${a}`);
