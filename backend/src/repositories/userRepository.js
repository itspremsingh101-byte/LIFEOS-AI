import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapUser } from './mappers.js';

async function hydrateUser(userRow, options = {}) {
  if (!userRow) return null;
  const supabase = getSupabaseAdmin();
  const [profRes, prefsRes] = await Promise.all([
    supabase.from('user_profiles').select('*').eq('user_id', userRow.id).maybeSingle(),
    supabase.from('user_preferences').select('*').eq('user_id', userRow.id).maybeSingle(),
  ]);
  const profileRow = assertDb(profRes, 'Failed to load user profile');
  const prefsRow = assertDb(prefsRes, 'Failed to load user preferences');
  return mapUser(userRow, profileRow, prefsRow, options);
}

export async function findUserByEmail(email, { includePasswordHash = false } = {}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('users')
    .select('*')
    .eq('email', String(email).trim().toLowerCase())
    .maybeSingle();
  const row = assertDb(res, 'Failed to query user by email');
  return hydrateUser(row, { includePasswordHash });
}

export async function findUserById(userId, { includePasswordHash = false } = {}) {
  if (!isValidUuid(String(userId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
  const row = assertDb(res, 'Failed to query user by id');
  return hydrateUser(row, { includePasswordHash });
}

export async function createUserWithDefaults({
  name,
  email,
  passwordHash,
  timezone = 'UTC',
  onboardingCompleted = false,
  profile = {},
}) {
  const supabase = getSupabaseAdmin();
  const cleanEmail = String(email).trim().toLowerCase();

  const userRes = await supabase
    .from('users')
    .insert({
      name,
      email: cleanEmail,
      password_hash: passwordHash,
      timezone,
      onboarding_completed: onboardingCompleted,
    })
    .select('*')
    .single();
  const userRow = assertDb(userRes, 'Failed to create user');

  const profRes = await supabase
    .from('user_profiles')
    .insert({
      user_id: userRow.id,
      preferred_name: profile.preferredName ?? name,
      profession_or_education: profile.professionOrEducation ?? '',
      daily_available_minutes: profile.dailyAvailableMinutes ?? 90,
      study_or_work_hours: profile.studyOrWorkHours ?? '',
      learning_style: profile.learningStyle ?? '',
      interests: profile.interests ?? [],
      existing_habits: profile.existingHabits ?? [],
      limitations: profile.limitations ?? [],
    })
    .select('*')
    .single();
  const profileRow = assertDb(profRes, 'Failed to create user profile');

  const prefsRes = await supabase
    .from('user_preferences')
    .insert({
      user_id: userRow.id,
    })
    .select('*')
    .single();
  const prefsRow = assertDb(prefsRes, 'Failed to create user preferences');

  return mapUser(userRow, profileRow, prefsRow);
}

export async function updateUserAndProfile({
  userId,
  name,
  timezone,
  onboardingCompleted,
  profile,
  preferences,
  automationState,
}) {
  const supabase = getSupabaseAdmin();

  const userPatch = {};
  if (name !== undefined) userPatch.name = name;
  if (timezone !== undefined) userPatch.timezone = timezone;
  if (onboardingCompleted !== undefined) userPatch.onboarding_completed = onboardingCompleted;
  if (automationState !== undefined) userPatch.automation_state = automationState;

  if (Object.keys(userPatch).length > 0) {
    const uRes = await supabase.from('users').update(userPatch).eq('id', userId).select('*').single();
    assertDb(uRes, 'Failed to update user');
  }

  if (profile) {
    const existingProf = assertDb(
      await supabase.from('user_profiles').select('*').eq('user_id', userId).maybeSingle()
    );
    const profPayload = {
      user_id: userId,
      preferred_name: profile.preferredName ?? existingProf?.preferred_name ?? '',
      profession_or_education:
        profile.professionOrEducation ?? existingProf?.profession_or_education ?? '',
      daily_available_minutes:
        profile.dailyAvailableMinutes ?? existingProf?.daily_available_minutes ?? 90,
      study_or_work_hours: profile.studyOrWorkHours ?? existingProf?.study_or_work_hours ?? '',
      learning_style: profile.learningStyle ?? existingProf?.learning_style ?? '',
      interests: profile.interests ?? existingProf?.interests ?? [],
      existing_habits: profile.existingHabits ?? existingProf?.existing_habits ?? [],
      limitations: profile.limitations ?? existingProf?.limitations ?? [],
    };
    const pRes = await supabase
      .from('user_profiles')
      .upsert(profPayload, { onConflict: 'user_id' })
      .select('*')
      .single();
    assertDb(pRes, 'Failed to update user profile');
  }

  if (preferences) {
    const existingPrefs = assertDb(
      await supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle()
    );
    const mergedNotifs = {
      inApp: true,
      browser: false,
      dailyPlan: true,
      reminders: true,
      missedTaskAlerts: true,
      weeklyReport: true,
      ...(existingPrefs?.notifications || {}),
      ...(preferences.notifications || {}),
    };
    const prefPayload = {
      user_id: userId,
      notifications: mergedNotifs,
      daily_reminder_hour: preferences.dailyReminderHour ?? existingPrefs?.daily_reminder_hour ?? 8,
      adaptive_rescheduling:
        preferences.adaptiveRescheduling ?? existingPrefs?.adaptive_rescheduling ?? true,
    };
    const prRes = await supabase
      .from('user_preferences')
      .upsert(prefPayload, { onConflict: 'user_id' })
      .select('*')
      .single();
    assertDb(prRes, 'Failed to update user preferences');
  }

  return findUserById(userId);
}

export async function updateUserAutomationState(userId, automationState) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('users')
    .update({ automation_state: automationState })
    .eq('id', userId)
    .select('id, automation_state')
    .single();
  return assertDb(res, 'Failed to update automation state');
}

export async function listAllUsers(limit = 500) {
  const supabase = getSupabaseAdmin();
  const [usersRes, profsRes, prefsRes] = await Promise.all([
    supabase.from('users').select('*').limit(limit),
    supabase.from('user_profiles').select('*'),
    supabase.from('user_preferences').select('*'),
  ]);
  const users = assertDb(usersRes, 'Failed to list users') || [];
  const profs = assertDb(profsRes, 'Failed to list profiles') || [];
  const prefs = assertDb(prefsRes, 'Failed to list preferences') || [];

  const profMap = new Map(profs.map((p) => [p.user_id, p]));
  const prefMap = new Map(prefs.map((p) => [p.user_id, p]));

  return users.map((u) => mapUser(u, profMap.get(u.id), prefMap.get(u.id)));
}
