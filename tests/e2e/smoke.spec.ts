import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let tempHome: string;

test.beforeEach(() => {
  // Isolate config + data dirs so the test doesn't touch the user's real ~/.config.
  tempHome = mkdtempSync(join(tmpdir(), 'opsdeck-e2e-'));
});

test.afterEach(() => {
  if (tempHome) rmSync(tempHome, { recursive: true, force: true });
});

test('app launches and renders the chrome', async () => {
  const app = await electron.launch({
    args: ['out/main/index.js'],
    env: {
      ...process.env,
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

  // Workspace switcher is in-memory and seeded with at least one option.
  const switcher = window.locator('[data-testid="workspace-switcher"]');
  await expect(switcher).toBeVisible();
  const options = switcher.locator('option');
  expect(await options.count()).toBeGreaterThanOrEqual(1);

  await app.close();
});
