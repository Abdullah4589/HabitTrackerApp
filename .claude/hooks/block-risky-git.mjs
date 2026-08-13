#!/usr/bin/env node
/**
 * PreToolUse hook (Bash): block git operations that bypass review or destroy
 * history.
 *
 * The project rule is that `main` is only ever updated by a merged pull
 * request whose CI passed. That rule is worth nothing if an agent can push
 * straight to it, so the dangerous shapes are refused here rather than
 * discouraged in prose.
 *
 * Exit 0 with no output = allowed.
 */

/**
 * Strip text that is *data*, not command. A commit message or a doc heredoc may
 * legitimately quote a dangerous command — refusing to let anyone write the
 * words "git reset --hard" in a commit message is exactly the kind of false
 * positive that gets a guardrail disabled. Only what the shell would execute
 * is matched.
 */
function stripLiterals(command) {
  return (
    String(command)
      // Heredoc bodies: <<EOF ... EOF, <<'EOF' ... EOF, <<-"EOF" ... EOF
      .replace(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[\s\S]*?^\s*\2\s*$/gm, ' <<HEREDOC ')
      // Message/file arguments: -m "..." / -m '...' / --message=...
      .replace(/(-m|--message)(\s+|=)(["'])(?:\\.|(?!\3)[\s\S])*\3/g, '$1 MSG')
  );
}

const RULES = [
  {
    // git push --force / -f, with or without --force-with-lease
    test: /\bgit\s+push\b[^\n;&|]*(--force(?!-with-lease)\b|\s-f\b)/,
    reason:
      'Force-pushing rewrites published history and can destroy a teammate\'s commits. ' +
      'If the branch genuinely needs rewriting, use --force-with-lease and have the user run it.',
  },
  {
    // any push whose refspec targets main/master
    test: /\bgit\s+push\b[^\n;&|]*\b(origin\s+)?(main|master)\b/,
    reason:
      'main is protected: it is only updated by merging a pull request whose CI passed. ' +
      'Push a feature branch and open a PR instead.',
  },
  {
    test: /\bgit\s+(commit|push)\b[^\n;&|]*--no-verify\b/,
    reason:
      '--no-verify skips the hooks that run the pre-commit gate. If a hook is failing, ' +
      'fix the underlying problem rather than bypassing the check.',
  },
  {
    test: /\bgit\s+reset\s+--hard\b/,
    reason:
      'git reset --hard discards uncommitted work irreversibly. Stash or commit first, ' +
      'or let the user run it once they know what will be lost.',
  },
  {
    test: /\bgit\s+checkout\b[^\n;&|]*\s--\s+\./,
    reason:
      'Checking out "." discards every uncommitted change in the tree. Revert specific ' +
      'files instead, so the blast radius is visible.',
  },
];

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Blocked by project guardrail: ${reason}`,
      },
    }),
  );
}

let raw = '';
process.stdin.on('data', chunk => (raw += chunk));
process.stdin.on('end', () => {
  let command = '';
  try {
    command = JSON.parse(raw)?.tool_input?.command ?? '';
  } catch {
    process.exit(0); // fail open on an unparseable payload
  }

  const executable = stripLiterals(command);
  const matched = RULES.find(rule => rule.test.test(executable));
  if (matched) deny(matched.reason);
  process.exit(0);
});
