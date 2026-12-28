import { test, expect } from '@playwright/test';
import { TEST_USERS, apiLogin, attachBrowserErrorGuards } from './helpers.mjs';

async function uiLogin(page, roleKey) {
  const creds = TEST_USERS[roleKey];
  await page.goto('/');
  await expect(page.locator('#login-view')).toBeVisible();
  await page.fill('#login-username', creds.username);
  await page.fill('#login-password', creds.password);
  await page.click('#login-submit');
  await expect(page.locator('#app-view')).toBeVisible();
}

test.describe('PWA UI, live calculation, RBAC & print view', () => {
  test('serves valid PWA manifest/service worker and rejects invalid login credentials', async ({ page, request }) => {
    const assertNoBrowserErrors = attachBrowserErrorGuards(page, { allowStatuses: [401] });

    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe('Sprint-Intensitätsrechner');
    expect(manifest.display).toBe('standalone');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    await page.goto('/');
    await expect(page.locator('#login-view')).toBeVisible();
    await expect(page.locator('#app-view')).toBeHidden();

    await page.fill('#login-username', TEST_USERS.coach.username);
    await page.fill('#login-password', 'wrong-password-123');
    await page.click('#login-submit');

    await expect(page.locator('#login-error')).toBeVisible();
    await expect(page.locator('#login-error')).toContainText('Benutzername oder Passwort ungültig.');

    assertNoBrowserErrors();
  });

  test('allows coach to create athlete, live-calculate 24 distances, persist across reload, and render single-page print view', async ({ page, playwright, baseURL }) => {
    const assertNoBrowserErrors = attachBrowserErrorGuards(page);
    const athleteName = `E2E Sprinter ${Date.now()}`;
    const cleanupCtx = await playwright.request.newContext({ baseURL });

    try {
      await uiLogin(page, 'coach');

      // Coach sees athlete actions but NOT admin user management
      await expect(page.locator('#btn-users')).toBeHidden();
      await expect(page.locator('#btn-athlete-add')).toBeVisible();

      // Create a new athlete via modal
      await page.click('#btn-athlete-add');
      await expect(page.locator('#athlete-modal')).toBeVisible();
      await page.fill('#athlete-name', athleteName);
      await page.fill('#athlete-group', 'U20 Sprint');
      await page.fill('#athlete-notes', 'Hallen- und Freiluftplanung');
      await page.click('#athlete-save-btn');
      await expect(page.locator('#athlete-modal')).toBeHidden();

      // Enter competition period and reference target times
      await page.fill('#input-period', 'Referenz 2026');
      await page.fill('#input-recorded-at', '2026-03-15');
      await page.fill('#input-t60', '7,75');
      await page.fill('#input-t100', '11,95');
      await page.fill('#input-t200', '24,00');
      await page.fill('#input-t400', '51,80');

      // Verify instant live calculation of all 24 rows
      await expect(page.locator('#intensity-tbody tr')).toHaveCount(24);

      const row30ts = page.locator('tr[data-row-id="30m_ts"] td');
      await expect(row30ts.nth(2)).toHaveText('6,484');
      await expect(row30ts.nth(3)).toHaveText('4,63');
      await expect(row30ts.nth(8)).toHaveText('5,14');
      await expect(row30ts.nth(9)).toHaveText(''); // I3 empty for TS

      const row30fl = page.locator('tr[data-row-id="30_60m_fl"] td');
      await expect(row30fl.nth(2)).toHaveText('9,462');
      await expect(row30fl.nth(3)).toHaveText('3,17');
      await expect(row30fl.nth(5)).toHaveText('3,34');
      await expect(row30fl.nth(17)).toHaveText('6,3');

      const row100hs = page.locator('tr[data-row-id="100m_hs"] td');
      await expect(row100hs.nth(2)).toHaveText('8,772');
      await expect(row100hs.nth(3)).toHaveText('11,4');
      await expect(row100hs.nth(11)).toHaveText('14,3');
      await expect(row100hs.nth(17)).toHaveText('22,8');

      const row600hs = page.locator('tr[data-row-id="600m_hs"] td');
      await expect(row600hs.nth(2)).toHaveText('6,854');
      await expect(row600hs.nth(3)).toHaveText('87,5');
      await expect(row600hs.nth(17)).toHaveText('175,1');

      // Save target times and verify reload persistence
      await expect(page.locator('#targets-dirty-indicator')).toBeVisible();
      await page.click('#btn-targets-save');
      await expect(page.locator('#targets-dirty-indicator')).toBeHidden();

      await page.reload();
      await expect(page.locator('#app-view')).toBeVisible();
      await expect(page.locator('#athlete-select')).toContainText(athleteName);
      // Select our created athlete if another athlete existed first
      const optionVal = await page.locator('#athlete-select option', { hasText: athleteName }).getAttribute('value');
      await page.selectOption('#athlete-select', optionVal);
      await expect(page.locator('#input-period')).toHaveValue('Referenz 2026');
      await expect(page.locator('#input-t60')).toHaveValue('7,75');
      await expect(page.locator('tr[data-row-id="100m_hs"] td').nth(3)).toHaveText('11,4');

      // Verify single-page A4 landscape print view layout
      await page.setViewportSize({ width: 1122, height: 794 });
      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('.print-header')).toBeVisible();
      await expect(page.locator('#print-athlete-name')).toHaveText(athleteName);
      await expect(page.locator('#print-t60')).toHaveText('7,75 s');
      await expect(page.locator('.topbar')).toBeHidden();
      await expect(page.locator('.controls-panel')).toBeHidden();

      const printHeight = await page.evaluate(() => {
        const main = document.querySelector('main.container');
        return main ? Math.ceil(main.getBoundingClientRect().bottom) : document.documentElement.scrollHeight;
      });
      expect(printHeight, 'Single-page A4 landscape print layout should fit within one page height').toBeLessThanOrEqual(730);

      await page.emulateMedia({ media: 'screen' });
      await page.click('#btn-logout');
      await expect(page.locator('#login-view')).toBeVisible();

      assertNoBrowserErrors();
    } finally {
      await apiLogin(cleanupCtx, 'admin');
      const all = await (await cleanupCtx.get('/api/api.php?action=all')).json();
      const target = all.athletes.find((a) => a.name === athleteName);
      if (target) {
        await cleanupCtx.delete(`/api/api.php?action=delete_athlete&id=${target.id}`);
      }
      await cleanupCtx.dispose();
    }
  });

  test('allows athlete to edit own linked profile & target times while keeping other athletes read-only', async ({ page, playwright, baseURL }) => {
    const assertNoBrowserErrors = attachBrowserErrorGuards(page);
    const adminCtx = await playwright.request.newContext({ baseURL });
    const coachCtx = await playwright.request.newContext({ baseURL });
    const tempUsername = `e2e_ui_ath_${Date.now()}`;
    const tempPassword = 'tempPassword123';
    const linkedName = `E2E Own Athlete ${Date.now()}`;
    const otherName = `E2E Other Athlete ${Date.now()}`;
    let tempUserId = null;
    let ownAthleteId = null;
    let otherAthleteId = null;

    try {
      await apiLogin(adminCtx, 'admin');
      await apiLogin(coachCtx, 'coach');

      const userCreateRes = await adminCtx.post('/api/users.php?action=save', {
        data: {
          username: tempUsername,
          display_name: 'UI Isolated Athlete',
          role: 'athlete',
          password: tempPassword,
        },
      });
      expect(userCreateRes.status()).toBe(200);
      tempUserId = (await userCreateRes.json()).id;

      const ownCreateRes = await coachCtx.post('/api/api.php?action=save_athlete', {
        data: {
          name: linkedName,
          training_group: 'Sprint A',
          user_id: tempUserId,
        },
      });
      ownAthleteId = (await ownCreateRes.json()).athlete.id;

      await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: ownAthleteId,
          period: 'Winter 2026',
          recorded_at: '2026-02-01',
          t60: 7.75,
          t100: 11.95,
        },
      });

      const otherCreateRes = await coachCtx.post('/api/api.php?action=save_athlete', {
        data: {
          name: otherName,
          training_group: 'Sprint B',
        },
      });
      otherAthleteId = (await otherCreateRes.json()).athlete.id;

      await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: otherAthleteId,
          period: 'Fremd 2026',
          recorded_at: '2026-03-01',
          t60: 7.4,
        },
      });

      // Log in via UI as our isolated athlete user
      await page.goto('/');
      await expect(page.locator('#login-view')).toBeVisible();
      await page.fill('#login-username', tempUsername);
      await page.fill('#login-password', tempPassword);
      await page.click('#login-submit');
      await expect(page.locator('#app-view')).toBeVisible();

      // Linked own athlete is preselected and editable
      await expect(page.locator('#athlete-select')).toHaveValue(String(ownAthleteId));
      await expect(page.locator('#input-period')).toHaveValue('Winter 2026');
      await expect(page.locator('tr[data-row-id="60m_ts"] td').nth(3)).toHaveText('7,75');

      await expect(page.locator('#readonly-notice')).toBeHidden();
      await expect(page.locator('#btn-print')).toBeVisible();
      await expect(page.locator('#btn-targets-save')).toBeVisible();
      await expect(page.locator('#btn-period-new')).toBeVisible();
      await expect(page.locator('#btn-athlete-edit')).toBeVisible();
      // Athletes cannot delete athlete profiles, create a second profile, or manage users
      await expect(page.locator('#btn-athlete-add')).toBeHidden();
      await expect(page.locator('#btn-athlete-delete')).toBeHidden();
      await expect(page.locator('#btn-users')).toBeHidden();

      // Athlete edits own target time and persists across reload
      await page.fill('#input-t60', '7,60');
      await page.click('#btn-targets-save');
      await expect(page.locator('#targets-dirty-indicator')).toBeHidden();

      await page.reload();
      await expect(page.locator('#athlete-select')).toHaveValue(String(ownAthleteId));
      await expect(page.locator('#input-t60')).toHaveValue('7,60');
      await expect(page.locator('tr[data-row-id="60m_ts"] td').nth(3)).toHaveText('7,60');

      // Switching to another athlete switches UI to read-only
      await page.selectOption('#athlete-select', String(otherAthleteId));
      await expect(page.locator('#input-period')).toHaveValue('Fremd 2026');
      await expect(page.locator('#readonly-notice')).toBeVisible();
      await expect(page.locator('#btn-targets-save')).toBeHidden();
      await expect(page.locator('#btn-period-new')).toBeHidden();
      await expect(page.locator('#btn-athlete-edit')).toBeHidden();
      await expect(page.locator('#input-t60')).toHaveAttribute('readonly', '');
      await expect(page.locator('#input-recorded-at')).toBeDisabled();

      assertNoBrowserErrors();
    } finally {
      if (ownAthleteId) {
        await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${ownAthleteId}`);
      }
      if (otherAthleteId) {
        await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${otherAthleteId}`);
      }
      if (tempUserId) {
        await adminCtx.delete(`/api/users.php?action=delete&id=${tempUserId}`);
      }
      await adminCtx.dispose();
      await coachCtx.dispose();
    }
  });

  test('allows admin to create and delete a user in the user management modal', async ({ page, playwright, baseURL }) => {
    const assertNoBrowserErrors = attachBrowserErrorGuards(page);
    const tempUsername = `e2e_ui_user_${Date.now()}`;
    const cleanupCtx = await playwright.request.newContext({ baseURL });

    try {
      await uiLogin(page, 'admin');
      await expect(page.locator('#btn-users')).toBeVisible();
      await page.click('#btn-users');
      await expect(page.locator('#users-modal')).toBeVisible();

      await page.fill('#user-username', tempUsername);
      await page.fill('#user-display', 'UI Temp Coach');
      await page.selectOption('#user-role', 'coach');
      await page.fill('#user-password', 'secret123');
      await page.click('#user-save-btn');

      const userRow = page.locator('#users-tbody tr', { hasText: tempUsername });
      await expect(userRow).toBeVisible();
      await expect(userRow).toContainText('Trainer');

      page.once('dialog', (dialog) => dialog.accept());
      await userRow.locator('[data-user-delete]').click();
      await expect(userRow).toHaveCount(0);

      assertNoBrowserErrors();
    } finally {
      await apiLogin(cleanupCtx, 'admin');
      const listRes = await cleanupCtx.get('/api/users.php?action=list');
      const data = await listRes.json();
      const leftover = data.users.find((u) => u.username === tempUsername);
      if (leftover) {
        await cleanupCtx.delete(`/api/users.php?action=delete&id=${leftover.id}`);
      }
      await cleanupCtx.dispose();
    }
  });

  test('renders mobile viewport without horizontal page overflow or overflowing target inputs', async ({ page }) => {
    const assertNoBrowserErrors = attachBrowserErrorGuards(page);

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await uiLogin(page, 'admin');

      const layout = await page.evaluate(() => {
        const vw = window.innerWidth;
        const docScrollWidth = document.documentElement.scrollWidth;
        const panelRect = document.querySelector('.controls-panel').getBoundingClientRect();
        const topbarRect = document.querySelector('.topbar').getBoundingClientRect();
        const inputs = ['#input-t60', '#input-t100', '#input-t200', '#input-t400'].map((sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return { sel, left: r.left, right: r.right, width: r.width };
        });
        return { vw, docScrollWidth, panelLeft: panelRect.left, panelRight: panelRect.right, topbarRight: topbarRect.right, inputs };
      });

      expect(layout.docScrollWidth, `No horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(layout.vw);
      expect(layout.topbarRight, `Topbar fits viewport at ${viewport.width}px`).toBeLessThanOrEqual(layout.vw + 1);
      for (const inp of layout.inputs) {
        expect(inp.left, `${inp.sel} left inside panel at ${viewport.width}px`).toBeGreaterThanOrEqual(layout.panelLeft);
        expect(inp.right, `${inp.sel} right inside panel at ${viewport.width}px`).toBeLessThanOrEqual(layout.panelRight + 1);
        expect(inp.width, `${inp.sel} remains usable at ${viewport.width}px`).toBeGreaterThan(80);
      }

      await page.click('#btn-logout');
      await expect(page.locator('#login-view')).toBeVisible();
    }

    assertNoBrowserErrors();
  });
});
