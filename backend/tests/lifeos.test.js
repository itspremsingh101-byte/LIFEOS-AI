import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-min-32-chars-long';
process.env.AUTOMATION_SECRET = 'test-automation-secret-12345';
process.env.GEMINI_API_KEY = 'placeholder_test_offline';

const { createPgTestHarness } = await import('./pgTestClient.js');
const { setSupabaseTestClient } = await import('../src/config/supabase.js');
const { createApp } = await import('../src/app.js');
const { getDateKeyInTimezone, startOfDayInTimezone, endOfDayInTimezone, dateAtLocalTimeInTimezone } = await import('../src/utils/dateTime.js');
const { getIsoWeekKey, startCronScheduler } = await import('../src/jobs/automationService.js');
const { retrieveRelevantMemories } = await import('../src/services/memoryService.js');
const { updateTaskRow } = await import('../src/repositories/taskRepository.js');

let pg;
let app;
let tokenA;
let userAId;
let tokenB;
let userBId;

before(async () => {
  const harness = await createPgTestHarness();
  pg = harness.pg;
  setSupabaseTestClient(harness.client);
  app = createApp();
});

after(async () => {
  setSupabaseTestClient(null);
  if (pg) await pg.close();
});

test('AUTH: register, login, password security, and /me', async () => {
  const regRes = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Saket User',
      email: 'saket@example.com',
      password: 'StrongPassword!123',
      timezone: 'Asia/Kolkata',
    });

  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.success, true);
  assert.ok(regRes.body.data.token);
  assert.equal(regRes.body.data.user.email, 'saket@example.com');
  assert.equal(regRes.body.data.user.passwordHash, undefined);
  assert.ok(regRes.body.data.user.id);
  assert.equal(regRes.body.data.user._id, regRes.body.data.user.id);

  tokenA = regRes.body.data.token;
  userAId = regRes.body.data.user.id;

  // Duplicate email rejected
  const dupRes = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Saket Dup',
      email: 'saket@example.com',
      password: 'StrongPassword!123',
    });
  assert.equal(dupRes.status, 409);

  // Wrong password rejected
  const badLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'saket@example.com', password: 'WrongPassword!' });
  assert.equal(badLogin.status, 401);

  // Valid login
  const goodLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'saket@example.com', password: 'StrongPassword!123' });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.body.data.token);

  // /me requires auth
  const unauthMe = await request(app).get('/api/auth/me');
  assert.equal(unauthMe.status, 401);

  const authMe = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(authMe.status, 200);
  assert.equal(authMe.body.data.user.email, 'saket@example.com');

  // Register second user for cross-user isolation & RLS tests
  const regB = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Other User',
      email: 'other@example.com',
      password: 'OtherPassword!123',
    });
  assert.equal(regB.status, 201);
  tokenB = regB.body.data.token;
  userBId = regB.body.data.user.id;
});

test('ONBOARDING: conversational extract and confirm saves profile & memories', async () => {
  const extractRes = await request(app)
    .post('/api/auth/onboarding/extract')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      narrative:
        'I am Saket, a college student. I know basic JavaScript and HTML. I have 2 hours per day in the evening and want to become a full-stack developer. College exams limit my mornings.',
      timezone: 'Asia/Kolkata',
    });

  assert.equal(extractRes.status, 200);
  assert.equal(extractRes.body.data.dailyAvailableMinutes, 120);

  const confirmRes = await request(app)
    .post('/api/auth/onboarding/confirm')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      preferredName: 'Saket',
      professionOrEducation: 'Computer Science Student',
      primaryGoals: ['Become a full-stack developer'],
      secondaryGoals: [],
      interests: ['React', 'Node.js'],
      skills: ['JavaScript ES6', 'HTML/CSS'],
      dailyAvailableMinutes: 120,
      studyOrWorkHours: '19:00 - 21:00',
      learningStyle: 'Project-based',
      existingHabits: ['Evening coding sprint'],
      limitations: ['College classes 9 AM - 4 PM'],
      timezone: 'Asia/Kolkata',
    });

  assert.equal(confirmRes.status, 200);
  assert.equal(confirmRes.body.data.user.onboardingCompleted, true);
  assert.ok(confirmRes.body.data.goalsCreated >= 1);
});

test('MEMORY: CRUD, ownership isolation, and hard deletion persistence', async () => {
  const createRes = await request(app)
    .post('/api/memories')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      category: 'Preferences',
      content: 'Prefers Pomodoro 45-minute study blocks with 10-minute breaks.',
      importance: 8,
    });

  assert.equal(createRes.status, 201);
  const memId = createRes.body.data.memory._id;

  // User B cannot modify or delete User A memory
  const crossPatch = await request(app)
    .patch(`/api/memories/${memId}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ content: 'Hacked memory' });
  assert.equal(crossPatch.status, 404);

  const crossDelete = await request(app)
    .delete(`/api/memories/${memId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(crossDelete.status, 404);

  // User A edits memory
  const patchRes = await request(app)
    .patch(`/api/memories/${memId}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ content: 'Prefers 35-minute Pomodoro study blocks.' });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.memory.content, 'Prefers 35-minute Pomodoro study blocks.');

  // User A deletes memory and verifies deletion persists in retrieval
  const delRes = await request(app)
    .delete(`/api/memories/${memId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(delRes.status, 200);

  const retrieved = await retrieveRelevantMemories({
    userId: userAId,
    query: 'Pomodoro study blocks',
    limit: 20,
  });
  assert.equal(retrieved.some((m) => String(m._id) === String(memId)), false);

  // Clear all memories without confirmation/approval must fail with 403
  const blockedClear = await request(app)
    .delete('/api/memories')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(blockedClear.status, 403);
});

test('ORCHESTRATOR & AGENTS: full-stack 90-day goal planning executes real tools and persists trace', async () => {
  const runRes = await request(app)
    .post('/api/agent/run')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      request: 'I want to become a full-stack developer in 90 days while maintaining my college studies.',
    });

  assert.equal(runRes.status, 201);
  const run = runRes.body.data.agentRun;
  assert.equal(run.status, 'completed');
  assert.equal(run.intent, 'goal_planning');
  assert.equal(run.usedFallback, true);
  assert.ok(run.agentsSelected.includes('Memory Agent'));
  assert.ok(run.agentsSelected.includes('Planning Agent'));
  assert.ok(run.agentsSelected.includes('Progress Agent'));
  assert.ok(run.agentsSelected.includes('Execution Agent'));
  assert.ok(run.steps.length >= 5);

  const toolNames = run.toolsUsed.map((t) => t.toolName);
  assert.ok(toolNames.includes('memorySearch'));
  assert.ok(toolNames.includes('memoryStore'));
  assert.ok(toolNames.includes('goalManager'));
  assert.ok(toolNames.includes('calculator'));
  assert.ok(toolNames.includes('calculateProgress'));
  assert.ok(toolNames.includes('planSaver'));
  assert.ok(toolNames.includes('taskManager'));
  assert.ok(toolNames.includes('reminderScheduler'));
  assert.ok(run.toolsUsed.every((t) => t.status === 'success'));
  assert.ok(run.result.tasksCreated >= 3);

  // Verify plans and tasks actually persisted in PostgreSQL
  const plansRes = await request(app)
    .get('/api/plans')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(plansRes.status, 200);
  assert.ok(plansRes.body.data.plans.length >= 1);

  const tasksRes = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(tasksRes.status, 200);
  assert.ok(tasksRes.body.data.tasks.length >= 3);

  // Verify User B cannot access User A's agent run
  const crossRun = await request(app)
    .get(`/api/agent/runs/${run._id}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(crossRun.status, 404);
});

test('PROGRESS & ADAPTATION: detects missed/overdue tasks and adapts schedule', async () => {
  const tasksRes = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${tokenA}`);
  const tasks = tasksRes.body.data.tasks;
  assert.ok(tasks.length >= 4);

  // Complete first task
  const compRes = await request(app)
    .patch(`/api/tasks/${tasks[0]._id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ status: 'completed' });
  assert.equal(compRes.status, 200);

  // Simulate 3 overdue missed tasks in PostgreSQL
  const pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  await Promise.all([
    updateTaskRow(userAId, tasks[1]._id, { dueDate: pastDate, status: 'missed' }),
    updateTaskRow(userAId, tasks[2]._id, { dueDate: pastDate, status: 'missed' }),
    updateTaskRow(userAId, tasks[3]._id, { dueDate: pastDate, status: 'missed' }),
  ]);

  const progRes = await request(app)
    .get('/api/progress')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(progRes.status, 200);
  assert.ok(progRes.body.data.completedCount >= 1);
  assert.ok(progRes.body.data.missedCount >= 3);
  assert.equal(progRes.body.data.decliningTrend, true);

  // Run Adaptation Agent through orchestrator
  const adaptRes = await request(app)
    .post('/api/agent/run')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      request: 'I missed 3 consecutive study sessions. Please adapt and adjust my daily schedule.',
    });

  assert.equal(adaptRes.status, 201);
  const run = adaptRes.body.data.agentRun;
  assert.equal(run.intent, 'schedule_adaptation');
  assert.ok(run.agentsSelected.includes('Adaptation Agent'));
  assert.ok(run.result.rescheduledCount >= 3);
});

test('APPROVAL GATE, PLAN REGRESSION, SSE STREAM & AUTOMATION SECURITY', async () => {
  // Risky agent action pauses for explicit approval
  const riskyRes = await request(app)
    .post('/api/agent/run')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ request: 'Please delete all memories from my account.' });

  assert.equal(riskyRes.status, 201);
  assert.equal(riskyRes.body.data.agentRun.status, 'awaiting_approval');
  const approvalId = riskyRes.body.data.agentRun.result.approvalId;
  assert.ok(approvalId);

  // Memories must still exist before approval
  const memBefore = await request(app)
    .get('/api/memories')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.ok(memBefore.body.data.count > 0);

  // Reject approval preserves memories and updates linked AgentRun
  const rejectRes = await request(app)
    .post(`/api/approvals/${approvalId}/reject`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.body.data.approval.status, 'rejected');

  // Protected automation endpoint rejects bad secret
  const badAuto = await request(app)
    .post('/api/automation/run')
    .set('x-automation-secret', 'wrong-secret')
    .send({ mode: 'daily' });
  assert.equal(badAuto.status, 403);

  // Valid automation secret runs daily automation and prevents duplicates
  const run1 = await request(app)
    .post('/api/automation/run')
    .set('x-automation-secret', 'test-automation-secret-12345')
    .send({ mode: 'daily' });
  assert.equal(run1.status, 200);
  assert.ok(run1.body.data.processedUsers >= 2);

  const run2 = await request(app)
    .post('/api/automation/run')
    .set('x-automation-secret', 'test-automation-secret-12345')
    .send({ mode: 'daily' });
  assert.equal(run2.status, 200);
  assert.equal(run2.body.data.results[0].daily.skipped, true);

  // Plan generation respects goal_planning intent even with adaptation keywords in description
  const trickyGoal = await request(app)
    .post('/api/goals')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'System Design Prep',
      description: 'Practice architecture with adaptive rescheduling and progress tracking.',
      category: 'study',
      priority: 'high',
    });
  assert.equal(trickyGoal.status, 201);
  const goalAId = trickyGoal.body.data.goal._id;

  // Cross-user task creation referencing User A goalId must be rejected
  const crossTask = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ title: 'Unauthorized link', goalId: goalAId });
  assert.equal(crossTask.status, 404);

  const genPlan = await request(app)
    .post('/api/plans/generate')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ goalId: goalAId, durationDays: 14 });
  assert.equal(genPlan.status, 201);
  assert.equal(genPlan.body.data.agentRun.intent, 'goal_planning');
  assert.ok(genPlan.body.data.tasksCreated >= 3);

  // SSE stream endpoint returns snapshot, step, tool, and complete events
  const sseRes = await request(app)
    .get(`/api/agent/runs/${genPlan.body.data.agentRun._id}/stream`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(sseRes.status, 200);
  assert.ok(sseRes.text.includes('event: snapshot'));
  assert.ok(sseRes.text.includes('event: step'));
  assert.ok(sseRes.text.includes('event: tool'));
  assert.ok(sseRes.text.includes('event: complete'));

  const queryTokenRes = await request(app).get(
    `/api/agent/runs/${genPlan.body.data.agentRun._id}/stream?token=${encodeURIComponent(tokenA)}`
  );
  assert.equal(queryTokenRes.status, 401);
});

test('POSTGRESQL RLS POLICIES: enforces strict row-level isolation for authenticated JWT claims', async () => {
  // Query as User A under RLS
  await pg.exec('BEGIN');
  await pg.exec(`SET LOCAL ROLE authenticated`);
  await pg.query(`SELECT set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userAId })]);
  const userAMemories = await pg.query('SELECT id, user_id FROM public.memories');
  const userAGoals = await pg.query('SELECT id, user_id FROM public.goals');
  await pg.exec('COMMIT');

  assert.ok(userAMemories.rows.length > 0);
  assert.ok(userAMemories.rows.every((r) => r.user_id === userAId));
  assert.ok(userAGoals.rows.length > 0);
  assert.ok(userAGoals.rows.every((r) => r.user_id === userAId));

  // Query & attempt cross-tenant write as User B under RLS
  await pg.exec('BEGIN');
  await pg.exec(`SET LOCAL ROLE authenticated`);
  await pg.query(`SELECT set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userBId })]);
  const userBSeesMemories = await pg.query('SELECT id, user_id FROM public.memories');
  const userBSeesGoals = await pg.query('SELECT id, user_id FROM public.goals');
  const userBSeesTasks = await pg.query('SELECT id, user_id FROM public.tasks');
  const userBSeesRuns = await pg.query('SELECT id, user_id FROM public.agent_runs');
  const userBUpdateA = await pg.query('UPDATE public.goals SET title = $1 WHERE user_id = $2 RETURNING id', [
    'RLS Breach Attempt',
    userAId,
  ]);
  assert.equal(userBSeesMemories.rows.filter((r) => r.user_id === userAId).length, 0);
  assert.equal(userBSeesGoals.rows.filter((r) => r.user_id === userAId).length, 0);
  assert.equal(userBSeesTasks.rows.filter((r) => r.user_id === userAId).length, 0);
  assert.equal(userBSeesRuns.rows.filter((r) => r.user_id === userAId).length, 0);
  assert.equal(userBUpdateA.rows.length, 0);

  // Inserting a row spoofed with User A's user_id must fail RLS WITH CHECK
  await assert.rejects(
    async () => {
      await pg.query(
        'INSERT INTO public.memories (user_id, category, content) VALUES ($1, $2, $3)',
        [userAId, 'Profile', 'Spoofed memory']
      );
    },
    (err) => err.code === '42501' || /row-level security/i.test(err.message)
  );
  await pg.exec('ROLLBACK');
});

test('FULL ROUTE COVERAGE: settings, goals, tasks delete, reminders, notifications, weekly progress, adapt & approve RPC', async () => {
  // 1. Settings update persists across profile & preferences tables
  const settingsRes = await request(app)
    .patch('/api/auth/settings')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      timezone: 'Asia/Kolkata',
      profile: { dailyAvailableMinutes: 105 },
      preferences: { dailyReminderHour: 7, adaptiveRescheduling: true },
    });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.data.user.profile.dailyAvailableMinutes, 105);
  assert.equal(settingsRes.body.data.user.preferences.dailyReminderHour, 7);

  // 2. Goals list, milestone update (using `id`), approval-gated delete & confirmed delete
  const goalsRes = await request(app)
    .get('/api/goals')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(goalsRes.status, 200);
  assert.ok(goalsRes.body.data.goals.length >= 1);

  const createdGoal = await request(app)
    .post('/api/goals')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'Temporary Route Coverage Goal',
      priority: 'high',
      milestones: [{ title: 'Initial Milestone' }],
    });
  assert.equal(createdGoal.status, 201);
  const tempGoal = createdGoal.body.data.goal;

  const patchGoal = await request(app)
    .patch(`/api/goals/${tempGoal.id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      status: 'active',
      milestones: [{ id: tempGoal.milestones[0].id, title: 'Updated Milestone', completed: true }],
    });
  assert.equal(patchGoal.status, 200);
  assert.equal(patchGoal.body.data.goal.milestones[0].title, 'Updated Milestone');
  assert.equal(patchGoal.body.data.goal.milestones[0].completed, true);

  // Deleting active high-priority goal without confirm creates approval gate (403)
  const blockedGoalDel = await request(app)
    .delete(`/api/goals/${tempGoal.id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(blockedGoalDel.status, 403);
  assert.equal(blockedGoalDel.body.code, 'APPROVAL_REQUIRED');

  // Approve that goal deletion atomically via resolve_approval_atomic RPC
  const goalApprovalId = blockedGoalDel.body.data.approval.id;
  const approveGoalDel = await request(app)
    .post(`/api/approvals/${goalApprovalId}/approve`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(approveGoalDel.status, 200);
  assert.equal(approveGoalDel.body.data.approval.status, 'approved');
  assert.equal(approveGoalDel.body.data.executionResult.deletedGoals, 1);

  // 3. Task creation + deletion
  const createTaskRes = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ title: 'Temporary standalone task', duration: 25, priority: 'low' });
  assert.equal(createTaskRes.status, 201);
  const tempTaskId = createTaskRes.body.data.task.id;

  const delTaskRes = await request(app)
    .delete(`/api/tasks/${tempTaskId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(delTaskRes.status, 200);
  assert.equal(delTaskRes.body.data.deletedId, tempTaskId);

  // 4. Plan adaptation, weekly progress & agent runs history
  const adaptRouteRes = await request(app)
    .post('/api/plans/adapt')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ reason: 'Route coverage verification' });
  assert.equal(adaptRouteRes.status, 200);

  const weeklyRes = await request(app)
    .get('/api/progress/weekly')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(weeklyRes.status, 200);
  assert.ok(weeklyRes.body.data.weeklyComparison);

  const runsListRes = await request(app)
    .get('/api/agent/runs')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(runsListRes.status, 200);
  assert.ok(runsListRes.body.data.runs.length >= 2);

  // 5. Reminders CRUD + ownership scoping
  const remCreate = await request(app)
    .post('/api/reminders')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'Evening DSA Focus',
      message: 'Start 45-minute practice sprint',
      scheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
  assert.equal(remCreate.status, 201);
  const remId = remCreate.body.data.reminder.id;

  const remList = await request(app)
    .get('/api/reminders')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(remList.status, 200);
  assert.ok(remList.body.data.reminders.some((r) => r.id === remId));

  const remPatch = await request(app)
    .patch(`/api/reminders/${remId}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ status: 'dismissed' });
  assert.equal(remPatch.status, 200);
  assert.equal(remPatch.body.data.reminder.status, 'dismissed');

  // 6. Notifications list, single mark-read, mark-all-read & approvals list
  const notifList = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(notifList.status, 200);
  assert.ok(notifList.body.data.notifications.length >= 1);
  const firstNotifId = notifList.body.data.notifications[0].id;

  const markOne = await request(app)
    .patch(`/api/notifications/${firstNotifId}/read`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(markOne.status, 200);
  assert.equal(markOne.body.data.notification.read, true);

  const markAll = await request(app)
    .patch('/api/notifications/read-all')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(markAll.status, 200);
  assert.equal(markAll.body.data.updated, true);

  const approvalsList = await request(app)
    .get('/api/approvals')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(approvalsList.status, 200);
  assert.ok(approvalsList.body.data.approvals.length >= 2);

  // 7. Authenticated self-catchup automation endpoint
  const selfAuto = await request(app)
    .post('/api/automation/self')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(selfAuto.status, 200);
  assert.ok(selfAuto.body.data.daily);
});

test('SECURITY DEFINER RPC permissions: only service_role can execute privileged functions', async () => {
  const { rows } = await pg.query(`
    SELECT
      has_function_privilege('anon', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS anon_can_save_plan,
      has_function_privilege('authenticated', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS authenticated_can_save_plan,
      has_function_privilege('service_role', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS service_can_save_plan,
      has_function_privilege('anon', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS anon_can_resolve_approval,
      has_function_privilege('authenticated', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS authenticated_can_resolve_approval,
      has_function_privilege('service_role', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS service_can_resolve_approval
  `);
  assert.deepEqual(rows[0], {
    anon_can_save_plan: false,
    authenticated_can_save_plan: false,
    service_can_save_plan: true,
    anon_can_resolve_approval: false,
    authenticated_can_resolve_approval: false,
    service_can_resolve_approval: true,
  });
});

test('TIMEZONE: daily boundaries, DST, local schedule times and cron singleton', () => {
  const indiaInstant = new Date('2026-12-05T20:00:00.000Z');
  assert.equal(getDateKeyInTimezone(indiaInstant, 'Asia/Kolkata'), '2026-12-06');
  assert.equal(startOfDayInTimezone(indiaInstant, 'Asia/Kolkata').toISOString(), '2026-12-05T18:30:00.000Z');
  assert.equal(dateAtLocalTimeInTimezone('2026-12-06', 18, 0, 'Asia/Kolkata').toISOString(), '2026-12-06T12:30:00.000Z');

  const dstDay = new Date('2026-03-08T16:00:00.000Z');
  assert.equal(startOfDayInTimezone(dstDay, 'America/New_York').toISOString(), '2026-03-08T05:00:00.000Z');
  assert.equal(endOfDayInTimezone(dstDay, 'America/New_York').toISOString(), '2026-03-09T03:59:59.999Z');
  assert.equal(startOfDayInTimezone('2026-03-08', 'America/Los_Angeles').toISOString(), '2026-03-08T08:00:00.000Z');
  assert.equal(getIsoWeekKey(new Date('2026-01-04T18:00:00.000Z'), 'Asia/Kolkata'), '2026-W01');

  const first = startCronScheduler();
  const second = startCronScheduler();
  assert.equal(first, second);
  first.stop();
});
