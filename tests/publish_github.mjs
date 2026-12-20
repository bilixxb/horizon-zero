/* Publishes the working tree to GitHub through the Git Data API using the
 * already-authenticated gh CLI. Needed here because direct git:// push to
 * github.com:443 is blocked on this network, while the gh API path works. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'bilixxb/horizon-zero';
const GH = 'C:/Program Files/GitHub CLI/gh.exe';
function gh(args, input) {
  return execFileSync(GH, args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: ROOT, windowsHide: true }).trim();
}
function gitApiPath(method, endpoint, body) {
  return gh(['api', '--method', method, 'repos/' + REPO + '/' + endpoint, '--input', '-'], JSON.stringify(body));
}
// 1. Collect deliverables (source, single-file game, docs, curated tests).
const excludeDirs = new Set(['.git', 'node_modules', 'shots', 'rec']);
const videoKeep = new Set(['cover.jpg', 'bilibili-title.txt', 'bilibili-description.txt', 'endcard.jpg']);
const skipTest = /^(debug|raw|rawhigh|probe\d*|dump|bili_check|rerecord_end)|\.log$/;
function walk(dir, rel, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + ent.name : ent.name;
    if (ent.isDirectory()) {
      if (excludeDirs.has(ent.name)) continue;
      if (r === 'docs/video') { for (const n of fs.readdirSync(path.join(dir, ent.name))) if (videoKeep.has(n)) out.push('docs/video/' + n); continue; }
      walk(path.join(dir, ent.name), r, out);
    } else {
      if (ent.name.endsWith('.tmp') || ent.name === 'qa-report.json' || ent.name === 'qa-run.log' || ent.name === 'server.log') continue;
      if (r.startsWith('tests/') && skipTest.test(ent.name)) continue;
      out.push(r);
    }
  }
}
// An empty GitHub repository cannot accept Git Data API blob calls until it has
// at least one commit, so seed a minimal README through the Contents API first.
let parentSha = null;
try {
  parentSha = JSON.parse(gh(['api', 'repos/' + REPO + '/git/ref/heads/main'])).object.sha;
} catch (e) {
  console.log('Empty repository: seeding initial branch commit via Contents API…');
  const seed = gitApiPath('PUT', 'contents/README.md', { message: 'chore: initialize repository', content: Buffer.from('# HORIZON ZERO\n\nPublishing in progress…\n').toString('base64') });
  parentSha = JSON.parse(gh(['api', 'repos/' + REPO + '/git/ref/heads/main'])).object.sha;
}
const files = [];
walk(ROOT, '', files);
files.sort();
console.log('Publishing ' + files.length + ' files to ' + REPO + ' (parent ' + parentSha.slice(0, 8) + ')');
const blobs = {};
for (const f of files) {
  const buf = fs.readFileSync(path.join(ROOT, f));
  const content = buf.toString('base64');
  const out = gitApiPath('POST', 'git/blobs', { content, encoding: 'base64' });
  const sha = JSON.parse(out).sha;
  blobs[f] = sha;
  console.log('blob', f, buf.length, sha.slice(0, 8));
}
const treeEntries = files.map(f => ({ path: f, mode: f.endsWith('.exe') ? '100755' : '100644', type: 'blob', sha: blobs[f] }));
const tree = JSON.parse(gitApiPath('POST', 'git/trees', { tree: treeEntries })).sha;
console.log('tree', tree);
const message = 'feat: HORIZON ZERO — all-ASCII hypersonic flight game v1.0.0\n\n'
  + '- 100% ASCII-rendered 3D world, jet, gates and cockpit HUD\n'
  + '- starts at 60.0 km/h; hold F for unlimited acceleration past Mach 1\n'
  + '- five procedural sectors: city, plains, desert mesa, archipelago, polar ice\n'
  + '- HORIZON RUN ring course, chase/cockpit cameras, clean HUD, procedural Web Audio\n'
  + '- single-file offline build, Playwright QA (17/17), 60 s showcase video and cover\n\n'
  + 'Built in one pass with DeepSeek V4.1 Flash (1214 wish-driven programming).';
const commitBody = { message, tree, parents: [parentSha] };
const commit = JSON.parse(gitApiPath('POST', 'git/commits', commitBody)).sha;
console.log('commit', commit);
gitApiPath('PATCH', 'git/refs/heads/main', { sha: commit, force: true });
try { gh(['api', '--method', 'PATCH', 'repos/' + REPO, '--input', '-'], JSON.stringify({ default_branch: 'main', homepage: 'https://github.com/' + REPO + '/blob/main/horizon-zero.html' })); } catch (e) { console.log('repo PATCH warning', e.message.slice(0, 200)); }
console.log('PUSHED https://github.com/' + REPO);
