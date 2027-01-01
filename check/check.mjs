/* Checks the files in model/source, model/publisher and model/links of a pull request against the state before it */
import { declaredLinks, linkId, loadSources } from './sources.mjs';

const COLUMNS = ['subject_id', 'predicate_id', 'predicate_modifier', 'object_id', 'mapping_justification', 'author_label', 'subject_type', 'mapping_date', 'comment'];
const REQUIRED = ['subject_id', 'predicate_id', 'object_id', 'mapping_justification', 'subject_type'];
const FIELDS = { source: ['ID', 'publisher', 'title', 'url', 'namespace', 'version', 'license'], publisher: ['ID', 'name', 'website'] };
const sourceOf = (id) => id.slice(0, id.indexOf(':'));

/** rows of a tab-separated table with the line they start on. Quoted cells may contain tabs, line breaks and doubled quotes */
export function parseTable(text) {
  const rows = [];
  let cells = [], cell = '', quoted = false, line = 1, start = 1;
  const end = () => {
    cells.push(cell);
    if (cells.length > 1 || cells[0] !== '') rows.push({ line: start, cells });
    cells = []; cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '#' && !cells.length && cell === '') {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === '\t') { cells.push(cell); cell = ''; }
    else if (c === '\n') { end(); start = line; }
    else if (c !== '\r') cell += c;
  }
  end();
  return { rows, unclosed: quoted };
}

/** groups of connected ids */
function groups(edges) {
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); }
    return x;
  };
  for (const [a, b] of edges) parent.set(find(a), find(b));
  const members = new Map();
  for (const x of parent.keys()) members.set(find(x), [...(members.get(find(x)) ?? []), x]);
  return { of: (x) => (parent.has(x) ? members.get(find(x)) : [x]), same: (a, b) => parent.has(a) && parent.has(b) && find(a) === find(b), all: () => [...members.values()] };
}

/** the files of one state, parsed. problem(level, file, line, text) is called for what cannot be read */
function parseFiles(files, problem) {
  const state = { source: new Map(), publisher: new Map(), links: [] };
  const pointers = new Set();
  for (const [file, text] of files) {
    const [, table, name] = /^model\/(source|publisher|links)\/(.+)$/.exec(file) ?? [];
    if (!table) continue;
    if (table === 'links' && name.endsWith('.sssom.tsv')) {
      const pair = name.slice(0, -'.sssom.tsv'.length);
      const { rows, unclosed } = parseTable(text);
      if (unclosed) problem('error', file, rows.at(-1)?.line, 'A quoted text is not closed');
      const head = rows.shift();
      const missing = REQUIRED.filter((c) => !head?.cells.includes(c));
      if (missing.length) { problem('error', file, head?.line, `Missing columns: ${missing.join(', ')}. They are separated by tabs`); continue; }
      const unknown = head.cells.filter((c) => !COLUMNS.includes(c));
      if (unknown.length) problem('error', file, head.line, `Unknown columns: ${unknown.join(', ')}. The app would lose them`);
      for (const { line, cells } of rows) {
        if (cells.length !== head.cells.length) { problem('error', file, line, `${cells.length} cells instead of ${head.cells.length}. They are separated by tabs`); continue; }
        state.links.push({ file, pair, line, predicate_modifier: '', ...Object.fromEntries(head.cells.map((c, i) => [c, cells[i]])) });
      }
      continue;
    }
    if (!name.endsWith('.json') || name.includes('/')) { problem('error', file, 1, 'Unexpected file'); continue; }
    let record;
    try { record = JSON.parse(text); } catch (e) { problem('error', file, 1, `Not valid JSON: ${e.message}`); continue; }
    if (record === null || typeof record !== 'object' || Array.isArray(record)) { problem('error', file, 1, 'Has to be a JSON object'); continue; }
    const id = name.slice(0, -5);
    if (record.ID !== id) problem('error', file, 1, `ID has to be "${id}", like the file name`);
    if (table === 'links') {
      pointers.add(id);
      if (record['string-pointer'] !== 'sssom.tsv' || Object.keys(record).length !== 2) problem('error', file, 1, 'Has to contain just ID and "string-pointer": "sssom.tsv"');
      if (!files.has(file.replace(/json$/, 'sssom.tsv'))) problem('error', file, 1, `The table ${id}.sssom.tsv is missing`);
      continue;
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) problem('error', file, 1, 'The id may contain only small letters, digits and single hyphens');
    for (const [k, v] of Object.entries(record)) {
      if (!FIELDS[table].includes(k)) problem('error', file, 1, `Unknown field ${k}. Possible are ${FIELDS[table].join(', ')}`);
      else if (typeof v !== 'string' || !v.trim()) problem('error', file, 1, `${k} has to be a text`);
    }
    state[table].set(id, { ...record, file });
  }
  for (const file of files.keys())
    if (file.endsWith('.sssom.tsv') && !pointers.has(file.slice('model/links/'.length, -'.sssom.tsv'.length)))
      problem('error', file, 1, 'The .json file next to it is missing, see "The link tables" in docs/guide.md');
  return state;
}

const key = (l) => `${l.subject_type} ${linkId(l.subject_id, l.object_id)}`;
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

/** head and base: maps of file name to content. Returns {problems, changed, summary}. problems: {level, file, line, text} */
export async function check({ head, base, root, getDocument, today = new Date() }) {
  const problems = [];
  const problem = (level, file, line, text) => problems.push({ level, file, line: line ?? 1, text });
  const changed = new Set([...head.keys(), ...base.keys()].filter((f) => head.get(f) !== base.get(f)));
  if (!changed.size) return { problems, changed, summary: null };

  /* what was wrong before is not the contributor's fault, unless it is in a file they touch */
  const now = parseFiles(head, (level, file, line, text) => problem(changed.has(file) ? level : 'warning', file, line, text));
  const before = parseFiles(base, () => {});

  const urls = new Map();
  const usable = [];
  for (const [id, s] of now.source) {
    const level = changed.has(s.file) ? 'error' : 'warning';
    if (typeof s.url !== 'string' || !/^https:\/\/[^\s]+$/.test(s.url)) { problem(level, s.file, 1, 'url has to be a web address that starts with https://'); continue; }
    const twin = urls.get(`${s.url} ${s.namespace ?? ''}`);
    if (twin) { problem(level, s.file, 1, `The source ${twin} has the same address`); continue; }
    urls.set(`${s.url} ${s.namespace ?? ''}`, id);
    usable.push(s);
  }
  for (const p of now.publisher.values()) {
    if (!changed.has(p.file)) continue;
    if (!p.name) problem('error', p.file, 1, 'name is missing');
    if (p.website && !/^https?:\/\/[^\s]+$/.test(p.website)) problem('error', p.file, 1, 'website has to be a web address');
  }

  const loaded = await loadSources(usable, root, getDocument);
  const sources = [];
  for (const s of usable) {
    const l = loaded.get(s.ID);
    const touched = changed.has(s.file);
    if (l.error) { problem(touched ? 'error' : 'warning', s.file, 1, `Cannot load the source: ${l.error}`); continue; }
    if (!touched) continue;
    const license = s.license ?? l.source.license;
    if (!license) problem(before.source.has(s.ID) ? 'warning' : 'error', s.file, 1, 'Neither this file nor the source states a license. Look it up and add "license", or write "not stated" if there is none');
    sources.push({ id: s.ID, isNew: !before.source.has(s.ID), title: s.title ?? l.source.title, classes: l.classes.length, properties: l.properties.length, license });
  }

  /* links */
  const known = new Set(before.links.map((l) => `${key(l)} ${l.predicate_modifier}`));
  const ends = new Map([...loaded].filter(([, l]) => !l.error).map(([id, l]) => [id, { 'rdfs class': new Set(l.classes.map((c) => c.id)), 'rdf property': new Set(l.properties.map((p) => p.id)) }]));
  const seen = new Map();
  const added = [];
  for (const l of now.links) {
    const touched = changed.has(l.file);
    const isNew = !known.has(`${key(l)} ${l.predicate_modifier}`);
    const level = touched ? 'error' : 'warning';
    const say = (text) => problem(level, l.file, l.line, text);
    const ids = [l.subject_id, l.object_id];
    if (l.predicate_id !== 'skos:exactMatch') say('predicate_id has to be skos:exactMatch');
    if (!['', 'Not'].includes(l.predicate_modifier)) say('predicate_modifier has to be empty or Not');
    if (l.mapping_justification !== 'semapv:ManualMappingCuration') say('mapping_justification has to be semapv:ManualMappingCuration: only decisions of people belong here');
    if (l.mapping_date && !isDay(l.mapping_date)) say(`mapping_date has to be a day such as ${today.toISOString().slice(0, 10)}`);
    /* one day of tolerance for time zones */
    else if (l.mapping_date && Date.parse(l.mapping_date) > today.getTime() + 864e5) say('mapping_date is in the future');
    if (isNew && !l.author_label) say('author_label is missing: who decided this?');
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(`${l.author_label ?? ''} ${l.comment ?? ''}`)) say('Contains an email address. Use a name, such as your GitHub user name');
    if (!['rdfs class', 'rdf property'].includes(l.subject_type)) { say('subject_type has to be rdfs class or rdf property'); continue; }
    if (ids.some((id) => !id.includes(':'))) { say('subject_id and object_id have to start with the id of a source and a colon'); continue; }
    if (ids[0] === ids[1]) { say('Something is always the same as itself'); continue; }
    const pair = ids.map(sourceOf).sort().join('--');
    if (pair !== l.pair) say(`Belongs into ${pair}.sssom.tsv`);
    const twin = seen.get(key(l));
    if (twin) { say(`${twin.predicate_modifier === l.predicate_modifier ? 'Repeats' : 'Contradicts'} line ${twin.line} of ${twin.file.split('/').pop()}`); continue; }
    seen.set(key(l), l);
    for (const id of ids) {
      const s = sourceOf(id);
      const e = ends.get(s);
      /* a decision stays if its class disappears from a newer version, in case it comes back */
      const gone = isNew ? 'error' : 'warning';
      if (!now.source.has(s)) problem(touched || changed.has(`model/source/${s}.json`) ? 'error' : 'warning', l.file, l.line, `There is no source ${s}`);
      else if (!e) { if (isNew) problem('error', l.file, l.line, `Cannot check ${id}, because its source does not load`); }
      else if (!e[l.subject_type].has(id)) {
        const other = l.subject_type === 'rdfs class' ? 'rdf property' : 'rdfs class';
        const like = [...e[l.subject_type]].find((x) => x.toLowerCase() === id.toLowerCase());
        problem(gone, l.file, l.line, `${s} has no ${l.subject_type === 'rdfs class' ? 'class' : 'property'} ${id}${like ? `. Did you mean ${like}?` : e[other].has(id) ? `, but a ${other === 'rdfs class' ? 'class' : 'property'}: correct subject_type` : ''}`);
      }
    }
    if (isNew) added.push(l);
  }

  /* what the links do together: "same as" passes along */
  const declared = declaredLinks(loaded);
  const edges = (links, type) => {
    const of = links.filter((l) => l.subject_type === type);
    const rejected = new Set(of.filter((l) => l.predicate_modifier === 'Not').map((l) => linkId(l.subject_id, l.object_id)));
    return [...of.filter((l) => l.predicate_modifier !== 'Not').map((l) => [l.subject_id, l.object_id]), ...(type === 'rdfs class' ? [...declared].filter(([id]) => !rejected.has(id)).map(([, e]) => e) : [])];
  };
  const effects = [];
  for (const type of ['rdfs class', 'rdf property']) {
    const [g0, g1] = [groups(edges(before.links, type)), groups(edges(now.links, type))];
    for (const l of seen.values())
      if (l.subject_type === type && l.predicate_modifier === 'Not' && g1.same(l.subject_id, l.object_id))
        problem(known.has(`${key(l)} Not`) && g0.same(l.subject_id, l.object_id) ? 'warning' : 'error', l.file, l.line, `Contradiction: ${l.subject_id} and ${l.object_id} are marked as different, but other links make them the same`);
    if (type === 'rdfs class')
      for (const m of g1.all()) {
        const parts = [...new Set(m.map((x) => g0.of(x)))].filter((p, i, a) => a.findIndex((q) => q[0] === p[0]) === i);
        if (parts.length > 1) effects.push({ size: m.length, joined: parts.filter((p) => p.length > 1).sort((a, b) => b.length - a.length), single: parts.filter((p) => p.length === 1).flat() });
      }
  }
  effects.sort((a, b) => b.joined.length - a.joined.length || b.size - a.size);
  const removed = before.links.filter((l) => !now.links.some((n) => key(n) === key(l) && n.predicate_modifier === l.predicate_modifier));
  const rank = { error: 0, warning: 1 };
  problems.sort((a, b) => rank[a.level] - rank[b.level] || (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  return { problems, changed, summary: { sources, gone: [...before.source.keys()].filter((id) => !now.source.has(id)), added, removed, effects, declared } };
}

/* texts come from the pull request: show them as they are, never as markup */
const code = (s) => `<code>${String(s).replace(/[&<>|\r\n`*_[\]\\]/g, (c) => `&#${c.charCodeAt(0)};`)}</code>`;
const some = (ids, n = 4) => ids.slice(0, n).map(code).join(', ') + (ids.length > n ? ` and ${ids.length - n} more` : '');

/** the result as Markdown, for the summary page of the run */
export function report({ problems, changed, summary }) {
  if (!summary) return '## Sources and links\n\nNo source, publisher or link file has changed.\n';
  const errors = problems.filter((p) => p.level === 'error');
  const warnings = problems.filter((p) => p.level === 'warning');
  const out = ['## Sources and links', '', errors.length ? `❌ **${errors.length} to fix**` : `✅ **${changed.size} changed files are fine**`, ''];
  const table = (rows) => out.push('| File | Line | Problem |', '|---|---|---|', ...rows.slice(0, 200).map((p) => `| ${code(p.file)} | ${p.line} | ${code(p.text)} |`), '');
  if (errors.length) table(errors);
  const approved = summary.added.filter((l) => l.predicate_modifier !== 'Not').length;
  const changes = [
    ...summary.sources.map((s) => `- ${s.isNew ? 'New source' : 'Changed source'} ${code(s.id)}: ${code(s.title)}, ${s.classes} classes, ${s.properties} properties, license ${s.license ? code(s.license) : 'not stated'}`),
    ...summary.gone.map((id) => `- Removed source ${code(id)}`),
    ...(summary.added.length ? [`- New decisions: ${approved} the same, ${summary.added.length - approved} different`] : []),
    ...(summary.removed.length ? [`- Removed decisions: ${summary.removed.length}`] : []),
  ];
  if (changes.length) out.push('### What changes', '', ...changes, '');
  if (summary.effects.length)
    out.push('### Effect on the groups', '', '"Same as" passes along, so look closely where two groups become one.', '', ...summary.effects.slice(0, 50).map((e) =>
      e.joined.length > 1 ? `- ⚠️ **Joins ${e.joined.length} groups** into one of ${e.size} classes: ${e.joined.map((g) => `${g.length} (${some(g, 3)})`).join(' with ')}${e.single.length ? `, and adds ${some(e.single)}` : ''}`
        : e.joined.length ? `- Adds ${some(e.single)} to a group of ${e.joined[0].length} (${some(e.joined[0], 3)})`
          : `- New group of ${e.size}: ${some(e.single)}`), '');
  if (warnings.length) { out.push('<details><summary>' + warnings.length + ' notes that do not block</summary>', ''); table(warnings); out.push('</details>', ''); }
  return out.join('\n') + '\n';
}
