import { test, expect } from '@playwright/test';
import { apiLogin, apiLogout } from './helpers.mjs';

test.describe('Backend stack & auth smoke tests', () => {
  test('reports unauthenticated status and blocks protected endpoints when logged out', async ({ request }) => {
    const meRes = await request.get('/api/auth.php?action=me');
    expect(meRes.status()).toBe(200);
    expect(await meRes.json()).toEqual({ authenticated: false });

    const usersRes = await request.get('/api/users.php?action=list');
    expect(usersRes.status()).toBe(401);
  });

  test('enforces role boundaries on api/users.php for athlete, coach, and admin', async ({ playwright, baseURL }) => {
    for (const deniedRole of ['athlete', 'coach']) {
      const ctx = await playwright.request.newContext({ baseURL });
      try {
        await apiLogin(ctx, deniedRole);
        const listRes = await ctx.get('/api/users.php?action=list');
        expect(listRes.status(), `${deniedRole} must not list users`).toBe(403);
      } finally {
        await ctx.dispose();
      }
    }

    const adminCtx = await playwright.request.newContext({ baseURL });
    try {
      await apiLogin(adminCtx, 'admin');
      const listRes = await adminCtx.get('/api/users.php?action=list');
      expect(listRes.status()).toBe(200);
      const data = await listRes.json();
      expect(Array.isArray(data.users)).toBe(true);
      expect(data.users.length).toBeGreaterThanOrEqual(3);
      for (const u of data.users) {
        expect(u).not.toHaveProperty('password_hash');
      }
      await apiLogout(adminCtx);
    } finally {
      await adminCtx.dispose();
    }
  });

  test('allows admin to create, update, and delete a user with clean teardown', async ({ playwright, baseURL }) => {
    const adminCtx = await playwright.request.newContext({ baseURL });
    const uniqueUsername = `e2e_tmp_${Date.now()}`;
    let createdId = null;

    try {
      await apiLogin(adminCtx, 'admin');

      const createRes = await adminCtx.post('/api/users.php?action=save', {
        data: {
          username: uniqueUsername,
          display_name: 'E2E Temporary Coach',
          role: 'coach',
          password: 'tempPassword123',
        },
      });
      expect(createRes.status()).toBe(200);
      const createBody = await createRes.json();
      expect(createBody.ok).toBe(true);
      createdId = createBody.id;
      expect(createdId).toBeGreaterThan(0);

      const updateRes = await adminCtx.post('/api/users.php?action=save', {
        data: {
          id: createdId,
          username: uniqueUsername,
          display_name: 'E2E Temporary Athlete',
          role: 'athlete',
          password: '',
        },
      });
      expect(updateRes.status()).toBe(200);

      const listRes = await adminCtx.get('/api/users.php?action=list');
      const listBody = await listRes.json();
      const found = listBody.users.find((u) => u.id === createdId);
      expect(found).toBeTruthy();
      expect(found.role).toBe('athlete');
      expect(found.display_name).toBe('E2E Temporary Athlete');
    } finally {
      if (createdId) {
        await adminCtx.delete(`/api/users.php?action=delete&id=${createdId}`);
      }
      await adminCtx.dispose();
    }
  });
});
