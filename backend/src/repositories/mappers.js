import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function assertDb(result, fallbackMessage = 'Database operation failed') {
  if (result?.error) {
    if (result.error.code === '23505') {
      throw new AppError('Duplicate record conflict', 409, 'DUPLICATE_RECORD');
    }
    if (result.error.code === '22P02') {
      throw new AppError('Invalid identifier format', 400, 'INVALID_ID');
    }
    throw new AppError(result.error.message || fallbackMessage, 500, 'DATABASE_ERROR');
  }
  return result?.data;
}

export function mapUser(userRow, profileRow = null, prefsRow = null, { includePasswordHash = false } = {}) {
  if (!userRow) return null;
  const mapped = {
    _id: userRow.id,
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    timezone: userRow.timezone || 'UTC',
    onboardingCompleted: Boolean(userRow.onboarding_completed),
    automationState: userRow.automation_state || {
      lastDailyRunDate: '',
      lastWeeklyRunWeek: '',
      aiUsageDate: '',
      aiCallsToday: 0,
    },
    profile: {
      preferredName: profileRow?.preferred_name ?? '',
      professionOrEducation: profileRow?.profession_or_education ?? '',
      dailyAvailableMinutes: profileRow?.daily_available_minutes ?? 90,
      studyOrWorkHours: profileRow?.study_or_work_hours ?? '',
      learningStyle: profileRow?.learning_style ?? '',
      interests: Array.isArray(profileRow?.interests) ? profileRow.interests : [],
      existingHabits: Array.isArray(profileRow?.existing_habits) ? profileRow.existing_habits : [],
      limitations: Array.isArray(profileRow?.limitations) ? profileRow.limitations : [],
    },
    preferences: {
      notifications: {
        inApp: true,
        browser: false,
        dailyPlan: true,
        reminders: true,
        missedTaskAlerts: true,
        weeklyReport: true,
        ...(prefsRow?.notifications || {}),
      },
      dailyReminderHour: prefsRow?.daily_reminder_hour ?? 8,
      adaptiveRescheduling: prefsRow?.adaptive_rescheduling ?? true,
    },
    createdAt: userRow.created_at,
    updatedAt: userRow.updated_at,
  };

  if (includePasswordHash) {
    mapped.passwordHash = userRow.password_hash;
  }
  return mapped;
}

export function mapMemory(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    category: row.category,
    content: row.content,
    keywords: Array.isArray(row.keywords) ? row.keywords : [],
    source: row.source,
    confidence: Number(row.confidence ?? 0.9),
    importance: Number(row.importance ?? 5),
    verified: Boolean(row.verified),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMilestone(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    goalId: row.goal_id,
    userId: row.user_id,
    title: row.title,
    description: row.description || '',
    targetDate: row.target_date,
    completed: Boolean(row.completed),
    completedAt: row.completed_at,
    position: row.position ?? 0,
  };
}

export function mapGoal(row, milestones = []) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description || '',
    category: row.category,
    deadline: row.deadline,
    priority: row.priority,
    status: row.status,
    weeklyTargetMinutes: row.weekly_target_minutes,
    milestones: milestones.map(mapMilestone),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapGoalRef(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    category: row.category,
    priority: row.priority,
    status: row.status,
  };
}

export function mapPlan(row, goalPopulated = null) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    goalId: goalPopulated || row.goal_id,
    title: row.title,
    summary: row.summary || '',
    startDate: row.start_date,
    endDate: row.end_date,
    tasks: Array.isArray(row.tasks) ? row.tasks : [],
    weeklyTargets: Array.isArray(row.weekly_targets) ? row.weekly_targets : [],
    adaptationReason: row.adaptation_reason || '',
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTask(row, goalPopulated = null) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    goalId: goalPopulated || row.goal_id,
    planId: row.plan_id,
    title: row.title,
    description: row.description || '',
    duration: row.duration,
    priority: row.priority,
    dueDate: row.due_date,
    status: row.status,
    completedAt: row.completed_at,
    rescheduleCount: row.reschedule_count ?? 0,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapAgentEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    stepNumber: row.step_number,
    phase: row.phase,
    agent: row.agent,
    message: row.message,
    status: row.status,
    durationMs: row.duration_ms ?? 0,
    timestamp: row.created_at,
  };
}

export function mapAgentRun(row, events = []) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    request: row.request,
    requestHash: row.request_hash,
    intent: row.intent,
    status: row.status,
    planningSummary: row.planning_summary || '',
    agentsSelected: Array.isArray(row.agents_selected) ? row.agents_selected : [],
    steps: events.map(mapAgentEvent),
    toolsUsed: Array.isArray(row.tools_used) ? row.tools_used : [],
    result: row.result ?? null,
    error: row.error || '',
    usedFallback: Boolean(row.used_fallback),
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapReminder(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    taskId: row.task_id,
    title: row.title,
    message: row.message || '',
    scheduledAt: row.scheduled_at,
    timezone: row.timezone || 'UTC',
    status: row.status,
    sentAt: row.sent_at,
    dedupeKey: row.dedupe_key || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNotification(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    type: row.type,
    read: Boolean(row.read),
    dedupeKey: row.dedupe_key || '',
    metadata: row.metadata ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapApproval(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    agentRunId: row.agent_run_id,
    action: row.action,
    description: row.description,
    payload: row.payload || {},
    status: row.status,
    expiresAt: row.expires_at,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
