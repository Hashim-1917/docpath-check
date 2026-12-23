#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { posix as path } from 'node:path';
import { pathToFileURL } from 'node:url';

// Keep offsets stable so diagnostics point to the original Markdown.
function mask(line) {
  return line.replace(/(\x60+)(?!\x60).*?\1(?!\x60)|\\./g, s => ' '.repeat(s.length));
}

function* links(markdown) {
  let fence;
  let number = 0;
  for (const raw of markdown.split(/\r?\n/)) {
    number++;
    const block = raw.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
    if (fence) {
      if (block && block[1].startsWith(fence) && !block[2].trim()) fence = null;
      continue;
    }
    if (block) { fence = block[1]; continue; }
    const line = mask(raw);
    const starts = /\]\([ \t]*|^ {0,3}\[[^\]]+\]:[ \t]*/g;
    for (const match of line.matchAll(starts)) {
      const start = match.index + match[0].length;
      const angle = line[start] === '<';
      const from = start + Number(angle);
      let end = from, depth = 0;
      for (; end < line.length; end++) {
        const c = raw[end];
        if (c === '\\') { end++; continue; }
        if (angle) { if (c === '>') break; continue; }
        if (/\s/.test(c)) break;
        if (c === '(') depth++;
        if (c === ')' && depth-- === 0) break;
      }
      if (angle && raw[end] !== '>') continue;
      yield { line: number, column: from + 1, target: raw.slice(from, end) };
    }
  }
}

export function checker(files) {
  const exact = new Set(['.']);
  for (const file of files) {
    for (let p = file; !exact.has(p); p = path.dirname(p)) exact.add(p);
  }
  const folded = new Map();
  for (const p of exact) {
    const key = p.toLowerCase();
    folded.set(key, folded.has(key) ? null : p);
  }
  return function check(file, markdown) {
    const results = [];
    for (const link of links(markdown)) {
      const raw = link.target.split(/[?#]/)[0];
      if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
      const report = (reason, suggestion) => results.push({ file, ...link, reason, suggestion });
      let decoded;
      try { decoded = decodeURIComponent(raw.replace(/\\([() ])/g, '$1')); }
      catch { report('invalid-encoding'); continue; }
      const root = decoded.startsWith('/');
      const base = root ? '.' : path.dirname(file);
      const dest = path.join(base, decoded.replace(/^\/+/, '')).replace(/\/$/, '') || '.';
      if (dest === '..' || dest.startsWith('../')) { report('outside-repo'); continue; }
      if (exact.has(dest)) continue;
      const correct = folded.get(dest.toLowerCase());
      if (!correct) { report('missing'); continue; }
      const relative = root ? '/' + correct : path.relative(base, correct);
      const url = relative.split('/').map(encodeURIComponent).join('/');
      report('case-mismatch', url + link.target.slice(raw.length));
    }
    return results;
  };
}

function main(args) {
  if (args.includes('--help')) {
    console.log('Usage: node check.mjs [--json]   Check Markdown in the Git index.');
    return;
  }
  if (args.some(arg => arg !== '--json')) throw Error('Unknown option. Try --help');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 ** 2 });
  process.chdir(git('rev-parse', '--show-toplevel').trimEnd());
  if (git('ls-files', '-u')) throw Error('Resolve Git conflicts before checking links');
  const entries = git('ls-files', '--stage', '-z').split('\0').filter(Boolean).map(row => {
    const tab = row.indexOf('\t');
    const [mode, oid] = row.slice(0, tab).split(' ');
    return { mode, oid, file: row.slice(tab + 1) };
  });
  const check = checker(entries.map(e => e.file));
  const docs = entries.filter(e => e.mode.startsWith('100') && /\.(md|markdown)$/i.test(e.file));
  const issues = docs.flatMap(e => check(e.file, git('cat-file', 'blob', e.oid)));
  if (args.includes('--json')) console.log(JSON.stringify({ checked: docs.length, issues }, null, 2));
  else {
    for (const i of issues) {
      console.log(i.file + ':' + i.line + ':' + i.column, i.reason, JSON.stringify(i.target),
        i.suggestion ? '→ ' + JSON.stringify(i.suggestion) : '');
    }
    console.log(docs.length, 'Markdown files checked,', issues.length, issues.length === 1 ? 'issue' : 'issues');
  }
  process.exitCode = issues.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
