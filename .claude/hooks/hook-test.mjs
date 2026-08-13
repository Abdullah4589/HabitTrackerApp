// Tests for the guardrail hooks. Run with: node .claude/hooks/hook-test.mjs
//
// A guardrail nobody tests is a guardrail nobody can trust — these assert both
// directions: that dangerous inputs are refused AND that ordinary work is not.
// The false-positive cases matter most; a hook that blocks legitimate edits is
// a hook someone will switch off.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve relative to this file so the suite runs from any working directory.
const HOOKS_DIR = dirname(fileURLToPath(import.meta.url));

function run(script, payload, env = {}) {
  const r = spawnSync('node', [join(HOOKS_DIR, script)], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    shell: false,
    env: { ...process.env, ...env },
  });
  const out = (r.stdout || '').trim();
  let denied = false;
  try {
    denied = JSON.parse(out)?.hookSpecificOutput?.permissionDecision === 'deny';
  } catch {}
  return { denied, out, status: r.status };
}

const secretCases = [
  ['.env (posix)', '/home/u/proj/.env', true],
  ['.env (windows)', 'C:\\proj\\.env', true],
  ['.env.local', 'C:\\proj\\.env.local', true],
  ['.env.example', 'C:\\proj\\.env.example', false],
  ['signing key', 'android/app/release.jks', true],
  ['private key', 'certs/server.pem', true],
  ['normal source', 'src/store.ts', false],
  ['env docs', 'docs/environment.md', false],
];

const gitCases = [
  ['force push', 'git push --force origin feature', true],
  ['force-with-lease', 'git push --force-with-lease origin feature', false],
  ['push to main', 'git push origin main', true],
  ['push feature branch', 'git push -u origin test/e2e-ci-and-bugfixes', false],
  ['commit --no-verify', 'git commit --no-verify -m "x"', true],
  ['reset --hard', 'git reset --hard origin/main', true],
  ['normal commit', 'git commit -m "feat: thing"', false],
  ['normal status', 'git status --short', false],
  // Regression: the first version of the hook matched dangerous phrases inside
  // heredocs and -m messages, so it blocked its own commit for *documenting*
  // what it blocks. Text is data; only what the shell executes should match.
  ['msg mentions reset', 'git commit -m "docs: explain why git reset --hard is banned"', false],
  ['msg mentions force', "git commit -m 'note: never git push --force to main'", false],
  ['heredoc mentions both', `git commit -F - <<'EOF'
feat: guardrails

Blocks git push --force and git reset --hard.
EOF`, false],
  ['real cmd after heredoc', `git commit -F - <<'EOF'
msg
EOF
git push --force origin main`, true],
];

let failures = 0;
console.log('--- block-secret-writes.mjs ---');
for (const [name, file_path, expectDeny] of secretCases) {
  const { denied } = run('block-secret-writes.mjs', { tool_input: { file_path } });
  const ok = denied === expectDeny;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(20)} denied=${denied} expected=${expectDeny}`);
}

console.log('--- block-risky-git.mjs ---');
for (const [name, command, expectDeny] of gitCases) {
  // Pin the branch so text-rule cases are not affected by the real checkout.
  const { denied } = run('block-risky-git.mjs', { tool_input: { command } }, { HOOK_TEST_BRANCH: 'feature/x' });
  const ok = denied === expectDeny;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(20)} denied=${denied} expected=${expectDeny}`);
}

// A bare `git push` names no branch, so these depend on the checked-out branch.
// HOOK_TEST_BRANCH drives that without checking anything out for real.
const bareCases = [
  ['bare push on main', 'git push', 'main', true],
  ['bare push on master', 'git push', 'master', true],
  ['bare push with flag on main', 'git push --verbose', 'main', true],
  ['bare push on feature', 'git push', 'feature/x', false],
  ['push -u feature branch', 'git push -u origin feature/x', 'feature/x', false],
  ['explicit other branch on main', 'git push origin feature/x', 'main', false],
];

console.log('--- block-risky-git.mjs (branch-aware) ---');
for (const [name, command, branch, expectDeny] of bareCases) {
  const { denied } = run('block-risky-git.mjs', { tool_input: { command } }, { HOOK_TEST_BRANCH: branch });
  const ok = denied === expectDeny;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(30)} on=${branch.padEnd(10)} denied=${denied} expected=${expectDeny}`);
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
