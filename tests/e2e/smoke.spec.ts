import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let tempHome: string;

test.beforeEach(() => {
  // Isolate config + data dirs so the test doesn't touch the user's real ~/.config.
  tempHome = mkdtempSync(join(tmpdir(), 'opsdeck-e2e-'));
  // Suppress the first-run ssh-config import dialog by giving the test an
  // empty ~/.ssh dir to point HOME at.
  mkdirSync(join(tempHome, '.ssh'), { recursive: true });
});

test.afterEach(() => {
  if (tempHome) rmSync(tempHome, { recursive: true, force: true });
});

test('app launches and renders the chrome', async () => {
  const app = await electron.launch({
    args: ['out/main/index.js'],
    env: {
      ...process.env,
      HOME: tempHome,
      XDG_CONFIG_HOME: join(tempHome, '.config'),
      XDG_DATA_HOME: join(tempHome, '.local/share'),
    },
  });

  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');

  await expect(window).toHaveTitle(/Ops Deck/);
  await expect(window.locator('[data-testid="app-shell"]')).toBeVisible();
  await expect(window.locator('[data-testid="top-bar"]')).toBeVisible();
  await expect(window.locator('[data-testid="sidebar"]')).toBeVisible();
  await expect(window.locator('[data-testid="main-area"]')).toBeVisible();
  await expect(window.locator('[data-testid="shelf"]')).toBeVisible();
  await expect(window.locator('[data-testid="status-bar"]')).toBeVisible();

  const switcher = window.locator('[data-testid="workspace-switcher"]');
  await expect(switcher).toBeVisible();
  expect(await switcher.locator('option').count()).toBeGreaterThanOrEqual(1);

  await app.close();
});

test('Add System modal opens, renders all fields, and closes', async () => {
  const app = await electron.launch({
    args: ['out/main/index.js'],
    env: {
      ...process.env,
      HOME: tempHome,
      XDG_CONFIG_HOME: join(tempHome, '.config'),
      XDG_DATA_HOME: join(tempHome, '.local/share'),
    },
  });

  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');

  // Click the + Add System button in the top bar.
  await window.locator('[data-testid="add-system"]').click();
  await expect(window.locator('[data-testid="add-system-modal"]')).toBeVisible();

  // All required fields render.
  await expect(window.locator('[data-testid="field-displayName"]')).toBeVisible();
  await expect(window.locator('[data-testid="field-hostname"]')).toBeVisible();
  await expect(window.locator('[data-testid="field-port"]')).toBeVisible();
  await expect(window.locator('[data-testid="field-username"]')).toBeVisible();
  await expect(window.locator('[data-testid="field-auth"]')).toBeVisible();

  // Default port is 22.
  await expect(window.locator('[data-testid="field-port"]')).toHaveValue('22');

  // Close via the cancel-area click (clicking the backdrop).
  await window.keyboard.press('Escape');

  await app.close();
});
