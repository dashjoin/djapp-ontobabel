/* node main.mjs [base]: checks the working tree against the last common state with base (default origin/main) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { check, report } from './check.mjs';

const root = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
const FOLDERS = ['model/source', 'model/publisher', 'model/links'];
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1e9 });

const from = git('merge-base', process.argv[2] ?? 'origin/main', 'HEAD').trim();
const base = new Map(git('ls-tree', '-r', '-z', '--name-only', from, '--', ...FOLDERS).split('\0').filter(Boolean).map((f) => [f, git('show', `${from}:${f}`)]));
const head = new Map();
for (const folder of FOLDERS)
  if (fs.existsSync(path.join(root, folder)))
    for (const e of fs.readdirSync(path.join(root, folder), { withFileTypes: true }))
      head.set(`${folder}/${e.name}`, e.isFile() ? fs.readFileSync(path.join(root, folder, e.name), 'utf8') : '');

const result = await check({ head, base, root });
const text = report(result);
/* annotations show up at the lines of the pull request */
if (process.env.GITHUB_ACTIONS) {
  const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  for (const p of result.problems.slice(0, 50)) console.log(`::${p.level} file=${esc(p.file).replace(/:/g, '%3A').replace(/,/g, '%2C')},line=${p.line}::${esc(p.text)}`);
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
else {
  for (const p of result.problems) console.log(`${p.level.toUpperCase()} ${p.file}:${p.line} ${p.text}`);
  console.log(text);
}
process.exitCode = result.problems.some((p) => p.level === 'error') ? 1 : 0;
