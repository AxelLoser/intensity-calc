import { expect } from '@playwright/test';

export const TEST_USERS = {
  admin: {
    username: process.env.TEST_ADMIN_USER || 'admin',
    password: process.env.TEST_ADMIN_PASS || 'admin123',
    role: 'admin',
  },
  coach: {
    username: process.env.TEST_COACH_USER || 'coach',
    password: process.env.TEST_COACH_PASS || 'coach123',
    role: 'coach',
  },
  athlete: {
    username: process.env.TEST_ATHLETE_USER || 'athlete',
    password: process.env.TEST_ATHLETE_PASS || 'athlete123',
    role: 'athlete',
  },
};

export async function apiLogin(request, roleKey) {
  const creds = TEST_USERS[roleKey];
  const res = await request.post('/api/auth.php?action=login', {
    data: { username: creds.username, password: creds.password },
  });
  expect(res.status(), `Login as ${roleKey} should succeed`).toBe(200);
  const body = await res.json();
  expect(body.authenticated).toBe(true);
  expect(body.user.role).toBe(creds.role);
  return body.user;
}

export async function apiLogout(request) {
  const res = await request.post('/api/auth.php?action=logout');
  expect(res.status()).toBe(200);
}

export function attachBrowserErrorGuards(page, { allowStatuses = [] } = {}) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      const isAllowedStatus = allowStatuses.some((code) =>
        text.includes(`status of ${code} (`),
      );
      if (!isAllowedStatus) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return () => {
    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  };
}
