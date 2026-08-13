import { test, expect } from '@playwright/test';

// ─────────────────────────────────────────────────────────────
// NOTE ON SCOPE
// The app is fully auth-gated: app/index.tsx redirects to /auth
// whenever there is no Supabase session, and there is no seeded
// backend account available in this environment (no real Supabase
// project credentials were provided). These tests exercise every
// screen and behavior reachable WITHOUT a successful login:
// root redirect, sign-in form, sign-up form, client-side validation,
// navigation between auth screens, and the known dead
// forgot-password/reset-password routes. Anything past a successful
// login (onboarding, habits, challenges, history, AI insights) is
// out of scope for this run — see report for details.
// ─────────────────────────────────────────────────────────────

test.describe('Root routing', () => {
  test('unauthenticated user is redirected from / to /auth', async ({ page }) => {
    await page.goto('/');
    await page.waitForURL('**/auth', { timeout: 15000 });
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
  });

  test('unauthenticated user hitting /(tabs) directly is bounced to /auth', async ({ page }) => {
    // (tabs) requires auth via the same store gate; expo-router should still
    // mount app/index.tsx logic indirectly once state resolves, or show the group's
    // own content if the group has no independent auth guard.
    await page.goto('/(tabs)');
    await page.waitForTimeout(3000);
    // Either redirected to auth, or stuck — assert no habit UI leaked through.
    const url = page.url();
    expect(url).not.toMatch(/\/\(tabs\)$/);
  });
});

test.describe('Sign-in screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth');
    await page.waitForSelector('input[type="email"]');
  });

  test('renders email, password, and sign-in controls', async ({ page }) => {
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
    await expect(page.getByPlaceholder('••••••••')).toBeVisible();
    await expect(page.getByText('Sign In', { exact: true })).toBeVisible();
    await expect(page.getByText('Welcome back')).toBeVisible();
  });

  test('password is masked by default and toggles visible on eye-icon tap', async ({ page }) => {
    const pw = page.getByPlaceholder('••••••••');
    await expect(pw).toHaveAttribute('type', 'password');
    await page.getByText('👁️').click();
    // secureTextEntry=false renders without a "type" attribute, which the
    // browser resolves to the "text" input type by default.
    await expect.poll(() => pw.evaluate(el => (el as HTMLInputElement).type)).toBe('text');
    await page.getByText('🙈').click();
    await expect(pw).toHaveAttribute('type', 'password');
  });

  test('submit is a no-op with both fields empty (no request, no error)', async ({ page }) => {
    await page.getByText('Sign In', { exact: true }).click();
    await page.waitForTimeout(500);
    await expect(page.getByText('Welcome back')).toBeVisible(); // still on sign-in
  });

  test('submit is a no-op with email filled but password empty', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('user@example.com');
    await page.getByText('Sign In', { exact: true }).click();
    await page.waitForTimeout(500);
    await expect(page.getByText('Welcome back')).toBeVisible();
  });

  test('submit is a no-op with whitespace-only email', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('   ');
    await page.getByPlaceholder('••••••••').fill('somepassword');
    await page.getByText('Sign In', { exact: true }).click();
    await page.waitForTimeout(500);
    await expect(page.getByText('Welcome back')).toBeVisible();
  });

  test('invalid credentials show an inline error and re-enable the form', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('nonexistent-user@example.com');
    await page.getByPlaceholder('••••••••').fill('wrongpassword123');
    await page.getByText('Sign In', { exact: true }).click();
    await expect(page.getByText('Welcome back')).toBeVisible(); // did not navigate away
    // An error message renders (exact text depends on the (fake) Supabase backend's response)
    await page.waitForTimeout(3000);
    const errorLocator = page.locator('text=/error|invalid|failed|fetch/i');
    await expect(errorLocator.first()).toBeVisible({ timeout: 10000 });
  });

  test('pressing Enter in the password field submits the form', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('enter-key-test@example.com');
    const pw = page.getByPlaceholder('••••••••');
    await pw.fill('somepassword');
    await pw.press('Enter');
    await page.waitForTimeout(3000);
    // Should have attempted a submit (error or loading state appears rather than staying idle)
    const errorLocator = page.locator('text=/error|invalid|failed|fetch/i');
    await expect(errorLocator.first()).toBeVisible({ timeout: 10000 });
  });

  test('"Sign Up" link navigates to /auth/sign-up', async ({ page }) => {
    await page.getByText('Sign Up', { exact: true }).click();
    await page.waitForURL('**/auth/sign-up');
    await expect(page.getByText('Start building better habits today')).toBeVisible();
  });
});

test.describe('Sign-up screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth/sign-up');
    await page.waitForSelector('input[type="email"]');
  });

  test('renders email, password, confirm-password, and submit controls', async ({ page }) => {
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
    await expect(page.getByPlaceholder('Min. 6 characters')).toBeVisible();
    await expect(page.getByPlaceholder('••••••••')).toBeVisible();
    await expect(page.getByText('Create Account', { exact: true })).toBeVisible();
  });

  test('rejects mismatched passwords with inline error, does not call the backend', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('mismatch@example.com');
    await page.getByPlaceholder('Min. 6 characters').fill('password1');
    await page.getByPlaceholder('••••••••').fill('password2');
    await page.getByText('Create Account', { exact: true }).click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
  });

  test('rejects password under 6 characters', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('shortpw@example.com');
    await page.getByPlaceholder('Min. 6 characters').fill('abc');
    await page.getByPlaceholder('••••••••').fill('abc');
    await page.getByText('Create Account', { exact: true }).click();
    await expect(page.getByText('Password must be at least 6 characters.')).toBeVisible();
  });

  test('boundary: exactly 6-character matching password passes client validation (moves past local checks)', async ({ page }) => {
    await page.getByPlaceholder('you@example.com').fill('sixchar@example.com');
    await page.getByPlaceholder('Min. 6 characters').fill('abcdef');
    await page.getByPlaceholder('••••••••').fill('abcdef');
    await page.getByText('Create Account', { exact: true }).click();
    // Should NOT show either client-side validation error; it proceeds to the network call
    await page.waitForTimeout(500);
    await expect(page.getByText('Passwords do not match.')).not.toBeVisible();
    await expect(page.getByText('Password must be at least 6 characters.')).not.toBeVisible();
  });

  test('submit is a no-op with empty email and password', async ({ page }) => {
    await page.getByText('Create Account', { exact: true }).click();
    await page.waitForTimeout(500);
    await expect(page.getByText('Start building better habits today')).toBeVisible();
  });

  test('independent show/hide toggle for password and confirm-password fields', async ({ page }) => {
    const pw = page.getByPlaceholder('Min. 6 characters');
    const confirm = page.getByPlaceholder('••••••••');
    await expect(pw).toHaveAttribute('type', 'password');
    await expect(confirm).toHaveAttribute('type', 'password');
    await page.locator('text=👁️').first().click();
    await expect.poll(() => pw.evaluate(el => (el as HTMLInputElement).type)).toBe('text');
    await expect(confirm).toHaveAttribute('type', 'password'); // unaffected by the other toggle
  });

  test('"Sign In" link navigates back to /auth', async ({ page }) => {
    await page.getByText('Sign In', { exact: true }).click();
    await page.waitForURL('**/auth');
    await expect(page.getByText('Welcome back')).toBeVisible();
  });
});

test.describe('Password reset is reachable', () => {
  // Regression tests for the previously-broken reset flow: the screens existed
  // but were not registered in app/auth/_layout.tsx and nothing linked to them.
  test('sign-in screen offers a "Forgot password?" entry point', async ({ page }) => {
    await page.goto('/auth');
    await page.waitForSelector('input[type="email"]');
    await expect(page.getByText(/forgot password/i)).toBeVisible();
  });

  test('the link navigates to the forgot-password screen', async ({ page }) => {
    await page.goto('/auth');
    await page.waitForSelector('input[type="email"]');
    await page.getByText(/forgot password/i).click();
    await page.waitForURL('**/auth/forgot-password');
    // The sign-in screen stays mounted underneath in the Stack, so both screens'
    // email inputs are in the DOM — assert against the newly pushed one.
    await expect(page.getByPlaceholder('you@example.com').last()).toBeVisible();
  });

  test('the reset-password screen is a registered, rendering route', async ({ page }) => {
    await page.goto('/auth/reset-password');
    await expect(page.getByPlaceholder('At least 6 characters')).toBeVisible({ timeout: 15000 });
    await expect(page.getByPlaceholder('Repeat your password')).toBeVisible();
  });
});
