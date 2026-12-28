import { test, expect } from '@playwright/test';
import { apiLogin } from './helpers.mjs';

test.describe('Domain API & RBAC boundaries (api/api.php)', () => {
  test('blocks unauthenticated requests across all domain endpoints with 401', async ({ request }) => {
    const checks = [
      await request.get('/api/api.php?action=all'),
      await request.post('/api/api.php?action=save_athlete', { data: { name: 'Unauth Athlete' } }),
      await request.delete('/api/api.php?action=delete_athlete&id=1'),
      await request.post('/api/api.php?action=save_target_time', { data: { athlete_id: 1, t60: 7.75 } }),
      await request.delete('/api/api.php?action=delete_target_time&id=1'),
    ];

    for (const res of checks) {
      expect(res.status()).toBe(401);
    }
  });

  test('allows coach to manage all athletes while athlete can manage only their own linked profile and target times', async ({ playwright, baseURL }) => {
    const adminCtx = await playwright.request.newContext({ baseURL });
    const coachCtx = await playwright.request.newContext({ baseURL });
    const athleteCtx = await playwright.request.newContext({ baseURL });
    const tempUsername = `e2e_self_ath_${Date.now()}`;
    const tempPassword = 'tempPassword123';
    let tempUserId = null;
    let foreignAthleteId = null;
    let ownAthleteId = null;

    try {
      await apiLogin(adminCtx, 'admin');
      await apiLogin(coachCtx, 'coach');

      // Create an isolated athlete user so parallel tests or local dev profiles never collide
      const userCreateRes = await adminCtx.post('/api/users.php?action=save', {
        data: {
          username: tempUsername,
          display_name: 'Isolated E2E Athlete',
          role: 'athlete',
          password: tempPassword,
        },
      });
      expect(userCreateRes.status()).toBe(200);
      tempUserId = (await userCreateRes.json()).id;

      const loginRes = await athleteCtx.post('/api/auth.php?action=login', {
        data: { username: tempUsername, password: tempPassword },
      });
      expect(loginRes.status()).toBe(200);
      const athleteUser = (await loginRes.json()).user;

      // Coach creates a foreign (unlinked) athlete and target time
      const foreignCreate = await coachCtx.post('/api/api.php?action=save_athlete', {
        data: {
          name: `Foreign Sprinter ${Date.now()}`,
          training_group: 'U20 Sprint',
          notes: 'Coach-managed',
        },
      });
      expect(foreignCreate.status()).toBe(200);
      foreignAthleteId = (await foreignCreate.json()).athlete.id;

      const foreignTtRes = await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: foreignAthleteId,
          period: 'Freiluft 2026',
          recorded_at: '2026-05-01',
          t60: 7.65,
          t100: '11,85',
        },
      });
      expect(foreignTtRes.status()).toBe(200);
      const foreignTt = (await foreignTtRes.json()).target_time;

      // Athlete CANNOT modify or delete the foreign athlete or its target times
      const deniedForeignCalls = [
        await athleteCtx.post('/api/api.php?action=save_athlete', {
          data: { id: foreignAthleteId, name: 'Hijacked' },
        }),
        await athleteCtx.delete(`/api/api.php?action=delete_athlete&id=${foreignAthleteId}`),
        await athleteCtx.post('/api/api.php?action=save_target_time', {
          data: { athlete_id: foreignAthleteId, t60: 7.75 },
        }),
        await athleteCtx.post('/api/api.php?action=save_target_time', {
          data: { id: foreignTt.id, athlete_id: foreignAthleteId, t60: 7.5 },
        }),
        await athleteCtx.delete(`/api/api.php?action=delete_target_time&id=${foreignTt.id}`),
      ];
      for (const res of deniedForeignCalls) {
        expect(res.status(), 'Athlete must receive 403 on foreign records').toBe(403);
      }

      // Athlete CAN create their own single profile (server enforces user_id = currentUser.id even if payload spoofs user_id)
      const ownCreate = await athleteCtx.post('/api/api.php?action=save_athlete', {
        data: {
          name: `Self Sprinter ${Date.now()}`,
          training_group: 'U18 Sprint',
          user_id: 1, // spoof attempt must be ignored server-side
          notes: 'Eigene Daten',
        },
      });
      expect(ownCreate.status()).toBe(200);
      const ownAthlete = (await ownCreate.json()).athlete;
      ownAthleteId = ownAthlete.id;
      expect(ownAthlete.user_id).toBe(athleteUser.id);

      // Athlete CANNOT create a second athlete profile
      const secondProfileAttempt = await athleteCtx.post('/api/api.php?action=save_athlete', {
        data: { name: 'Second Athlete Attempt' },
      });
      expect(secondProfileAttempt.status()).toBe(403);

      // Athlete CAN update own profile, but CANNOT delete even own athlete profile
      const ownUpdate = await athleteCtx.post('/api/api.php?action=save_athlete', {
        data: {
          id: ownAthleteId,
          name: `${ownAthlete.name} Updated`,
          training_group: 'U20 Sprint',
          notes: 'Aktualisiert',
        },
      });
      expect(ownUpdate.status()).toBe(200);
      expect((await ownUpdate.json()).athlete.training_group).toBe('U20 Sprint');

      const ownDeleteAttempt = await athleteCtx.delete(`/api/api.php?action=delete_athlete&id=${ownAthleteId}`);
      expect(ownDeleteAttempt.status()).toBe(403);

      // Athlete CAN create, update, and delete target times for own profile
      const ownTtCreate = await athleteCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: ownAthleteId,
          period: 'Halle 2026',
          recorded_at: '2026-01-15',
          t60: '7,75',
          t200: '24,00',
        },
      });
      expect(ownTtCreate.status()).toBe(200);
      const ownTt = (await ownTtCreate.json()).target_time;
      expect(ownTt.t60).toBe(7.75);
      expect(ownTt.t200).toBe(24);

      const ownTtUpdate = await athleteCtx.post('/api/api.php?action=save_target_time', {
        data: {
          id: ownTt.id,
          athlete_id: ownAthleteId,
          period: 'Halle 2026 rev',
          recorded_at: '2026-01-20',
          t60: 7.72,
          t100: 11.95,
        },
      });
      expect(ownTtUpdate.status()).toBe(200);
      expect((await ownTtUpdate.json()).target_time.period).toBe('Halle 2026 rev');

      // Athlete CANNOT hijack foreign target_time ID even by sending own athlete_id
      const hijackTtAttempt = await athleteCtx.post('/api/api.php?action=save_target_time', {
        data: {
          id: foreignTt.id,
          athlete_id: ownAthleteId,
          t60: 7.5,
        },
      });
      expect(hijackTtAttempt.status()).toBe(403);

      // Athlete CAN delete own target time
      const ownTtDelete = await athleteCtx.delete(`/api/api.php?action=delete_target_time&id=${ownTt.id}`);
      expect(ownTtDelete.status()).toBe(200);

      // Athlete can read all athletes (without assignable_users list)
      const athleteAllRes = await athleteCtx.get('/api/api.php?action=all');
      expect(athleteAllRes.status()).toBe(200);
      const allData = await athleteAllRes.json();
      expect(allData.assignable_users).toEqual([]);
      expect(allData.athletes.some((a) => a.id === foreignAthleteId)).toBe(true);
      expect(allData.athletes.some((a) => a.id === ownAthleteId)).toBe(true);

      // Coach can edit and delete BOTH athletes (with cascade removal of target_times)
      const coachEditOwn = await coachCtx.post('/api/api.php?action=save_target_time', {
        data: { athlete_id: ownAthleteId, period: 'Coach Entry', t60: 7.6 },
      });
      expect(coachEditOwn.status()).toBe(200);

      const delForeign = await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${foreignAthleteId}`);
      expect(delForeign.status()).toBe(200);
      foreignAthleteId = null;

      const delOwn = await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${ownAthleteId}`);
      expect(delOwn.status()).toBe(200);
      ownAthleteId = null;

      const afterAll = await (await coachCtx.get('/api/api.php?action=all')).json();
      expect(afterAll.target_times.some((t) => t.id === foreignTt.id)).toBe(false);
    } finally {
      if (foreignAthleteId) {
        await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${foreignAthleteId}`);
      }
      if (ownAthleteId) {
        await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${ownAthleteId}`);
      }
      if (tempUserId) {
        await adminCtx.delete(`/api/users.php?action=delete&id=${tempUserId}`);
      }
      await adminCtx.dispose();
      await coachCtx.dispose();
      await athleteCtx.dispose();
    }
  });

  test('allows admin full domain access and validates invalid payloads cleanly', async ({ playwright, baseURL }) => {
    const adminCtx = await playwright.request.newContext({ baseURL });
    let createdAthleteId = null;

    try {
      await apiLogin(adminCtx, 'admin');

      // Admin sees assignable_users in GET ?action=all
      const initialAll = await (await adminCtx.get('/api/api.php?action=all')).json();
      expect(initialAll.assignable_users.length).toBeGreaterThanOrEqual(3);

      // Validation errors on athlete
      const missingName = await adminCtx.post('/api/api.php?action=save_athlete', { data: { name: '   ' } });
      expect(missingName.status()).toBe(400);

      const badUserId = await adminCtx.post('/api/api.php?action=save_athlete', {
        data: { name: 'Bad Link', user_id: 999999 },
      });
      expect(badUserId.status()).toBe(400);

      // Create valid athlete for target time validation tests
      const createRes = await adminCtx.post('/api/api.php?action=save_athlete', {
        data: { name: `Admin Test Athlete ${Date.now()}` },
      });
      expect(createRes.status()).toBe(200);
      createdAthleteId = (await createRes.json()).athlete.id;

      // Validation errors on target times
      const emptyTargets = await adminCtx.post('/api/api.php?action=save_target_time', {
        data: { athlete_id: createdAthleteId, period: 'Leer' },
      });
      expect(emptyTargets.status()).toBe(400);

      const outOfRange = await adminCtx.post('/api/api.php?action=save_target_time', {
        data: { athlete_id: createdAthleteId, t60: 0.4 },
      });
      expect(outOfRange.status()).toBe(400);

      const badDate = await adminCtx.post('/api/api.php?action=save_target_time', {
        data: { athlete_id: createdAthleteId, t100: 11.95, recorded_at: '2026-02-30' },
      });
      expect(badDate.status()).toBe(400);

      const missingAthlete = await adminCtx.post('/api/api.php?action=save_target_time', {
        data: { athlete_id: 999999, t100: 11.95 },
      });
      expect(missingAthlete.status()).toBe(404);
    } finally {
      if (createdAthleteId) {
        await adminCtx.delete(`/api/api.php?action=delete_athlete&id=${createdAthleteId}`);
      }
      await adminCtx.dispose();
    }
  });
});
