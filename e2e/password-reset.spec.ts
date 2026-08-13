import { test, expect } from '@playwright/test';

// ─────────────────────────────────────────────────────────────
// Regression tests for the password-reset defects that were documented
// in CLAUDE.md under "Known issues / open bugs" and have since been
// fixed. They intercept the outgoing Supabase Auth requests so the
// assertions run against the app's real client-side behavior without
// needing a live backend. These must stay green — each one maps to a
// specific bug that shipped once already.
// ─────────────────────────────────────────────────────────────

test.describe('forgot-password sends the correct redirect URL', () => {
  test('resetPasswordForEmail should redirect into the reset-password screen, not the app root', async ({ page }) => {
    let capturedRedirectTo: string | null = null;

    await page.route('**/auth/v1/recover*', async route => {
      const body = route.request().postDataJSON() as { email: string; options?: { redirect_to?: string } };
      // Supabase JS sends redirect target as a query param, not the body, on some versions;
      // capture from both to be safe.
      const url = new URL(route.request().url());
      capturedRedirectTo = url.searchParams.get('redirect_to') ?? (body as any)?.redirect_to ?? null;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/auth/forgot-password');
    await page.waitForSelector('input[type="email"]');
    await page.getByPlaceholder('you@example.com').fill('reset-target@example.com');
    await page.getByText('Send Reset Link', { exact: true }).click();
    await expect(page.getByText('Check your email')).toBeVisible({ timeout: 10000 });

    // The deep link must land the user on the screen that collects a new
    // password, not the bare app root (which has no recovery-session handling).
    expect(capturedRedirectTo).toBe('habittrackerapp://auth/reset-password');
  });
});

test.describe('Reset-password screen', () => {
  // The original defect here was a *type* error: reset-password.tsx called
  // `useStore(s => s.setPasswordRecovery)`, an action that did not exist on
  // StoreState, so the selector resolved to undefined and calling it threw.
  // That path only runs with a live recovery session, which this suite has no
  // way to produce — so the real guard is `npm run typecheck` in CI (it fails
  // on the missing action) plus a store unit test. What e2e can prove is that
  // the screen is registered, renders, and validates before touching the
  // backend, none of which was true when the route was unregistered.
  test('renders its fields and raises no page errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto('/auth/reset-password');
    await expect(page.getByPlaceholder('At least 6 characters')).toBeVisible({ timeout: 15000 });
    await expect(page.getByPlaceholder('Repeat your password')).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test('mismatched passwords are rejected before any backend call', async ({ page }) => {
    let backendCalled = false;
    await page.route('**/auth/v1/user*', async route => {
      backendCalled = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/auth/reset-password');
    await page.waitForSelector('input');
    await page.getByPlaceholder('At least 6 characters').fill('newpassword123');
    await page.getByPlaceholder('Repeat your password').fill('different456');
    await page.getByText('Update Password', { exact: true }).click();

    await expect(page.getByText(/passwords don't match/i)).toBeVisible();
    expect(backendCalled).toBe(false);
  });

  test('a password under 6 characters is rejected before any backend call', async ({ page }) => {
    let backendCalled = false;
    await page.route('**/auth/v1/user*', async route => {
      backendCalled = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/auth/reset-password');
    await page.waitForSelector('input');
    await page.getByPlaceholder('At least 6 characters').fill('abc');
    await page.getByPlaceholder('Repeat your password').fill('abc');
    await page.getByText('Update Password', { exact: true }).click();

    await expect(page.getByText(/at least 6 characters/i).first()).toBeVisible();
    expect(backendCalled).toBe(false);
  });
});
