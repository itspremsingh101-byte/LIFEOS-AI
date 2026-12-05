import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapAgentEvent, mapAgentRun } from './mappers.js';

export async function findRecentDuplicateRun(userId, requestHash, windowMs = 10000) {
  const supabase = getSupabaseAdmin();
  const sinceIso = new Date(Date.now() - windowMs).toISOString();
  const res = await supabase
    .from('agent_runs')
    .select('*')
    .eq('user_id', userId)
    .eq('request_hash', requestHash)
    .gte('started_at', sinceIso)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const row = assertDb(res, 'Failed to check duplicate agent run');
  if (!row) return null;

  const evRes = await supabase
    .from('agent_events')
    .select('*')
    .eq('agent_run_id', row.id)
    .order('step_number', { ascending: true });
  const events = assertDb(evRes, 'Failed to load agent events') || [];
  return mapAgentRun(row, events);
}

export async function createAgentRunRow({ userId, request, requestHash, intent }) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('agent_runs')
    .insert({
      user_id: userId,
      request,
      request_hash: requestHash,
      intent,
      status: 'running',
      started_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  return mapAgentRun(assertDb(res, 'Failed to create agent run'), []);
}

export async function insertAgentEvent({
  agentRunId,
  userId,
  stepNumber,
  phase,
  agent = 'Orchestrator',
  message,
  status = 'success',
  durationMs = 0,
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('agent_events')
    .insert({
      agent_run_id: agentRunId,
      user_id: userId,
      step_number: stepNumber,
      phase,
      agent,
      message,
      status,
      duration_ms: durationMs,
    })
    .select('*')
    .single();
  return mapAgentEvent(assertDb(res, 'Failed to record agent event'));
}

export async function saveAgentRunState(agentRun) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('agent_runs')
    .update({
      status: agentRun.status,
      planning_summary: agentRun.planningSummary || '',
      agents_selected: agentRun.agentsSelected || [],
      tools_used: agentRun.toolsUsed || [],
      result: agentRun.result ?? null,
      error: agentRun.error || '',
      used_fallback: Boolean(agentRun.usedFallback),
      completed_at: agentRun.completedAt ? new Date(agentRun.completedAt).toISOString() : null,
    })
    .eq('id', agentRun.id)
    .eq('user_id', agentRun.userId)
    .select('*')
    .single();

  const row = assertDb(res, 'Failed to persist agent run state');
  return mapAgentRun(row, agentRun.steps || []);
}

export async function listAgentRunsByUser(userId, limit = 40) {
  const supabase = getSupabaseAdmin();
  const runsRes = await supabase
    .from('agent_runs')
    .select('*')
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .limit(limit);
  const runs = assertDb(runsRes, 'Failed to list agent runs') || [];
  if (runs.length === 0) return [];

  const runIds = runs.map((r) => r.id);
  const evRes = await supabase
    .from('agent_events')
    .select('*')
    .eq('user_id', userId)
    .in('agent_run_id', runIds)
    .order('step_number', { ascending: true });
  const events = assertDb(evRes, 'Failed to load agent events') || [];

  const evByRun = new Map();
  for (const ev of events) {
    if (!evByRun.has(ev.agent_run_id)) evByRun.set(ev.agent_run_id, []);
    evByRun.get(ev.agent_run_id).push(ev);
  }

  return runs.map((r) => mapAgentRun(r, evByRun.get(r.id) || []));
}

export async function findAgentRunById(userId, runId) {
  if (!isValidUuid(String(runId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('agent_runs')
    .select('*')
    .eq('id', runId)
    .eq('user_id', userId)
    .maybeSingle();
  const row = assertDb(res, 'Failed to fetch agent run');
  if (!row) return null;

  const evRes = await supabase
    .from('agent_events')
    .select('*')
    .eq('agent_run_id', row.id)
    .eq('user_id', userId)
    .order('step_number', { ascending: true });
  const events = assertDb(evRes, 'Failed to load agent run events') || [];

  return mapAgentRun(row, events);
}
