#!/usr/bin/env node
/**
 * PostToolUse hook (Write|Edit): typecheck after a TypeScript file changes.
 *
 * Runs asynchronously so it never blocks the edit. On failure it exits 2,
 * which wakes the model with the compiler output — so a type error is caught
 * within seconds of being introduced rather than at the next CI run.
 *
 * This is the guard that would have caught the missing `setPasswordRecovery`
 * action on the store, which shipped as dead code because nothing typechecked
 * between writing the screen and committing it.
 */

import { spawnSync } from 'node:child_process';

let raw = '';
process.stdin.on('data', chunk => (raw += chunk));
process.stdin.on('end', () => {
  let filePath = '';
  try {
    const payload = JSON.parse(raw);
    filePath = payload?.tool_input?.file_path ?? payload?.tool_response?.filePath ?? '';
  } catch {
    process.exit(0);
  }

  // Only TypeScript sources are worth a compile pass.
  if (!/\.tsx?$/i.test(String(filePath))) process.exit(0);

  const result = spawnSync('npx', ['tsc', '--noEmit'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });

  if (result.status === 0) process.exit(0);

  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  const errors = output.split('\n').filter(Boolean).slice(0, 15).join('\n');

  console.log(
    `Typecheck failed after editing ${filePath}. Fix these before continuing:\n\n${errors}`,
  );
  process.exit(2); // exit 2 = blocking error; the message is fed back to the model
});
