import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checker } from './check.mjs';

const run = checker(['docs/index.md', 'docs/Start Here.md', 'img/Logo(2).png', 'README.md']);
const check = text => run('docs/index.md', text);

test('case suggestion preserves URL suffix and encodes spaces', () => {
  assert.deepEqual(check('intro\n[go](start%20here.md?q=1#x)'), [{
    file: 'docs/index.md', line: 2, column: 6, reason: 'case-mismatch',
    target: 'start%20here.md?q=1#x', suggestion: 'Start%20Here.md?q=1#x'
  }]);
});
test('directories, references, angle destinations and nested parentheses', () => {
  assert.deepEqual(check('[go](../img/) ![pic](/img/Logo(2).png "title")\n[a]: <Start Here.md>'), []);
  assert.equal(check('[a]: <Missing File.md>')[0].reason, 'missing');
});
test('ignores examples and network links', () => {
  assert.deepEqual(check('`[x](a)` [x](https://example.com) [a](#b) [cdn](//a)\n~~~~\n[x](a)\n~~~\n[x](a)\n~~~~'), []);
});
test('malformed and escaping destinations', () => {
  assert.deepEqual(check('[a](%ZZ) [b](../../file) [c](no.md)').map(x => x.reason),
    ['invalid-encoding', 'outside-repo', 'missing']);
});
test('ambiguous case gets no automatic suggestion', () => {
  assert.equal(checker(['Foo','foo'])('a.md','[x](FOO)')[0].suggestion, undefined);
});
test('CLI reads staged blobs even after working copy edits', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'docpath-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd });
  const cli = () => spawnSync(process.execPath, [fileURLToPath(new URL('./check.mjs', import.meta.url)), '--json'], { cwd, encoding: 'utf8' });
  git('init', '-q');
  writeFileSync(join(cwd,'README.md'), '[a](a.md)');
  writeFileSync(join(cwd,'A.md'), '');
  git('add','.');
  writeFileSync(join(cwd,'README.md'), '[a](A.md)');
  const result = cli();
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(result.stdout).issues[0].suggestion, 'A.md');
  git('add','.');
  assert.equal(cli().status, 0);
});
