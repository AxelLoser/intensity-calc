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

  test('allows coach to manage athletes and target times while athlete has read-only access', async ({ playwright, baseURL }) => {
    const coachCtx = await playwright.request.newContext({ baseURL });
    const athleteCtx = await playwright.request.newContext({ baseURL });
    let createdAthleteId = null;

    try {
      await apiLogin(coachCtx, 'coach');
      const athleteUser = await apiLogin(athleteCtx, 'athlete');

      // Athlete cannot write to any mutating endpoint
      const deniedCalls = [
        await athleteCtx.post('/api/api.php?action=save_athlete', { data: { name: 'Blocked Athlete' } }),
        await athleteCtx.delete('/api/api.php?action=delete_athlete&id=1'),
        await athleteCtx.post('/api/api.php?action=save_target_time', { data: { athlete_id: 1, t60: 7.75 } }),
        await athleteCtx.delete('/api/api.php?action=delete_target_time&id=1'),
      ];
      for (const res of deniedCalls) {
        expect(res.status(), 'Athlete must receive 403 on write operations').toBe(403);
      }

      // Coach creates an athlete linked to the athlete user account
      const createAthleteRes = await coachCtx.post('/api/api.php?action=save_athlete', {
        data: {
          name: `E2E Sprinter ${Date.now()}`,
          training_group: 'U20 Sprint',
          user_id: athleteUser.id,
          notes: 'Halle 2026',
        },
      });
      expect(createAthleteRes.status()).toBe(200);
      const { athlete } = await createAthleteRes.json();
      createdAthleteId = athlete.id;
      expect(athlete.user_id).toBe(athleteUser.id);
      expect(athlete.training_group).toBe('U20 Sprint');

      // Coach updates the athlete
      const updateAthleteRes = await coachCtx.post('/api/api.php?action=save_athlete', {
        data: {
          id: createdAthleteId,
          name: `${athlete.name} Updated`,
          training_group: 'Aktive Sprint',
          user_id: athleteUser.id,
          notes: 'Freiluft 2026',
        },
      });
      expect(updateAthleteRes.status()).toBe(200);
      const updatedAthlete = (await updateAthleteRes.json()).athlete;
      expect(updatedAthlete.training_group).toBe('Aktive Sprint');

      // Coach creates two target time entries (testing comma parsing and partial targets)
      const tt1Res = await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: createdAthleteId,
          period: 'Halle 2026',
          recorded_at: '2026-01-15',
          t60: '7,75',
          t100: null,
          t200: '24,00',
          t400: null,
        },
      });
      expect(tt1Res.status()).toBe(200);
      const tt1 = (await tt1Res.json()).target_time;
      expect(tt1.t60).toBe(7.75);
      expect(tt1.t100).toBeNull();
      expect(tt1.t200).toBe(24);

      const tt2Res = await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          athlete_id: createdAthleteId,
          period: 'Freiluft 2026',
          recorded_at: '2026-05-01',
          t60: 7.65,
          t100: '11,85',
          t200: 23.8,
          t400: '51,40',
        },
      });
      expect(tt2Res.status()).toBe(200);
      const tt2 = (await tt2Res.json()).target_time;

      // Coach updates tt1
      const tt1UpdateRes = await coachCtx.post('/api/api.php?action=save_target_time', {
        data: {
          id: tt1.id,
          athlete_id: createdAthleteId,
          period: 'Halle 2026 rev',
          recorded_at: '2026-01-20',
          t60: 7.72,
          t100: 11.95,
          t200: 24.0,
          t400: 51.8,
        },
      });
      expect(tt1UpdateRes.status()).toBe(200);
      expect((await tt1UpdateRes.json()).target_time.period).toBe('Halle 2026 rev');

      // Athlete can read all athletes and target times (ordered newest first), without assignable_users list
      const athleteAllRes = await athleteCtx.get('/api/api.php?action=all');
      expect(athleteAllRes.status()).toBe(200);
      const allData = await athleteAllRes.json();
      expect(allData.assignable_users).toEqual([]);
      expect(allData.athletes.some((a) => a.id === createdAthleteId)).toBe(true);

      const athleteTimes = allData.target_times.filter((t) => t.athlete_id === createdAthleteId);
      expect(athleteTimes.length).toBe(2);
      expect(athleteTimes[0].id).toBe(tt2.id);
      expect(athleteTimes[1].id).toBe(tt1.id);

      // Coach deletes one target time entry
      const delTtRes = await coachCtx.delete(`/api/api.php?action=delete_target_time&id=${tt1.id}`);
      expect(delTtRes.status()).toBe(200);

      // Coach deletes the athlete (cascades remaining target time tt2)
      const delAthleteRes = await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${createdAthleteId}`);
      expect(delAthleteRes.status()).toBe(200);
      createdAthleteId = null;

      // Verify cascade removal
      const afterAll = await (await coachCtx.get('/api/api.php?action=all')).json();
      expect(afterAll.target_times.some((t) => t.id === tt2.id)).toBe(false);
    } finally {
      if (createdAthleteId) {
        await coachCtx.delete(`/api/api.php?action=delete_athlete&id=${createdAthleteId}`);
      }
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
