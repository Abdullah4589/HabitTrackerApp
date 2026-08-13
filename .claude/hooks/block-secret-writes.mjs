#!/usr/bin/env node
/**
 * PreToolUse hook (Write|Edit): refuse to write secret-bearing files.
 *
 * `.env` is gitignored, so an agent editing it produces a change nothing
 * reviews and nothing ships — and the far worse case is a real key being
 * written somewhere that *is* tracked. A written rule asks the agent not to;
 * this makes it unable to.
 *
 * Exit 0 with no output = allowed. Emitting a `deny` decision blocks the call
 * and hands the reason back to the model.
 */

/**
 * Templates are committed on purpose and hold placeholders, not secrets —
 * `.env.example` is how a new developer learns which variables exist, so the
 * guardrail must not make it unmaintainable.
 */
const TEMPLATE_ALLOWLIST = [/(^|\/)\.env\.(example|sample|template)$/i];

const SECRET_PATTERNS = [
  /(^|\/)\.env($|\.)/i, // .env, .env.local, .env.production
  /\.(pem|key|p12|pfx|jks|keystore|mobileprovision)$/i, // private keys / signing material
  /(^|\/)(secrets?|credentials?)\.(json|ya?ml|ts|js|toml)$/i, // secrets.json, credentials.yaml
  /(^|\/)(id_rsa|id_ed25519|\.npmrc|\.netrc)$/i, // ssh keys, registry auth
  /(^|\/)google-services\.json$/i,
  /(^|\/)GoogleService-Info\.plist$/i,
];

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
}

let raw = '';
process.stdin.on('data', chunk => (raw += chunk));
process.stdin.on('end', () => {
  let filePath = '';
  try {
    filePath = JSON.parse(raw)?.tool_input?.file_path ?? '';
  } catch {
    // Unparseable payload: fail open rather than blocking every edit.
    process.exit(0);
  }

  const normalised = String(filePath).replace(/\\/g, '/');
  const isTemplate = TEMPLATE_ALLOWLIST.some(re => re.test(normalised));
  if (!isTemplate && SECRET_PATTERNS.some(re => re.test(normalised))) {
    deny(
      `Blocked by project guardrail: "${filePath}" holds secrets and is gitignored. ` +
        'Never write credentials into the repo. The OpenRouter key belongs in Supabase ' +
        'Edge Function secrets; Supabase values belong in the developer\'s own .env, ' +
        'which they edit by hand. If a new variable is genuinely needed, add it to ' +
        '.env.example with a placeholder value instead.',
    );
  }
  process.exit(0);
});
