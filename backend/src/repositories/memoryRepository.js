import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapMemory } from './mappers.js';

export const MEMORY_CATEGORIES = [
  'Profile',
  'Goals',
  'Preferences',
  'Habits',
  'Skills',
  'Limitations',
  'Achievements',
  'Progress',
];

export async function findMemoriesByCategory(userId, category, limit = 50) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('memories')
    .select('*')
    .eq('user_id', userId)
    .eq('category', category)
    .limit(limit);
  return (assertDb(res, 'Failed to query memories by category') || []).map(mapMemory);
}

export async function findMemoryCandidates({ userId, categories = [], limit = 80 }) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('memories')
    .select('*')
    .eq('user_id', userId)
    .order('importance', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (Array.isArray(categories) && categories.length > 0) {
    query = query.in('category', categories);
  }

  const res = await query;
  return (assertDb(res, 'Failed to query memory candidates') || []).map(mapMemory);
}

export async function listMemoriesQuery({ userId, category, search, limit = 100 }) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('memories')
    .select('*')
    .eq('user_id', userId)
    .order('importance', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(Math.min(Number(limit) || 100, 200));

  if (category && category !== 'All') {
    query = query.eq('category', category);
  }
  if (search && search.trim()) {
    query = query.ilike('content', `%${search.trim()}%`);
  }

  const res = await query;
  return (assertDb(res, 'Failed to list memories') || []).map(mapMemory);
}

export async function createMemoryRow({
  userId,
  category,
  content,
  keywords = [],
  source = 'manual',
  confidence = 0.9,
  importance = 5,
  verified = true,
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('memories')
    .insert({
      user_id: userId,
      category,
      content,
      keywords,
      source,
      confidence,
      importance,
      verified,
    })
    .select('*')
    .single();
  return mapMemory(assertDb(res, 'Failed to create memory'));
}

export async function findMemoryById(userId, memoryId) {
  if (!isValidUuid(String(memoryId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('memories')
    .select('*')
    .eq('id', memoryId)
    .eq('user_id', userId)
    .maybeSingle();
  return mapMemory(assertDb(res, 'Failed to fetch memory'));
}

export async function updateMemoryRow(userId, memoryId, patch) {
  if (!isValidUuid(String(memoryId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const dbPatch = {};
  if (patch.category !== undefined) dbPatch.category = patch.category;
  if (patch.content !== undefined) dbPatch.content = patch.content;
  if (patch.keywords !== undefined) dbPatch.keywords = patch.keywords;
  if (patch.source !== undefined) dbPatch.source = patch.source;
  if (patch.confidence !== undefined) dbPatch.confidence = patch.confidence;
  if (patch.importance !== undefined) dbPatch.importance = patch.importance;
  if (patch.verified !== undefined) dbPatch.verified = patch.verified;

  const res = await supabase
    .from('memories')
    .update(dbPatch)
    .eq('id', memoryId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  return mapMemory(assertDb(res, 'Failed to update memory'));
}

export async function deleteMemoryRow(userId, memoryId) {
  if (!isValidUuid(String(memoryId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('memories')
    .delete()
    .eq('id', memoryId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  return mapMemory(assertDb(res, 'Failed to delete memory'));
}

export async function deleteAllMemoriesByUser(userId) {
  const supabase = getSupabaseAdmin();
  const res = await supabase.from('memories').delete().eq('user_id', userId).select('id');
  const rows = assertDb(res, 'Failed to clear memories') || [];
  return rows.length;
}
