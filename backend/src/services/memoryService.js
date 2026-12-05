import {
  findMemoriesByCategory,
  findMemoryCandidates,
  listMemoriesQuery,
  createMemoryRow,
  findMemoryById,
  updateMemoryRow,
  deleteMemoryRow,
  deleteAllMemoriesByUser,
} from '../repositories/memoryRepository.js';
import { findApprovedActionById } from '../repositories/opsRepository.js';
import { AppError } from '../utils/errors.js';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'can', 'may', 'might',
  'i', 'my', 'me', 'we', 'our', 'you', 'your', 'they', 'their', 'it', 'its', 'this',
  'that', 'these', 'those', 'want', 'need', 'like', 'about', 'into', 'how', 'what', 'when',
]);

export function extractKeywords(text = '') {
  const tokens = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));

  return [...new Set(tokens)].slice(0, 24);
}

export function computeTokenSimilarity(textA, textB) {
  const setA = new Set(extractKeywords(textA));
  const setB = new Set(extractKeywords(textB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export async function upsertMemory({
  userId,
  category,
  content,
  source = 'manual',
  confidence = 0.9,
  importance = 5,
  verified = true,
}) {
  const cleanContent = content.trim();
  const keywords = extractKeywords(cleanContent);

  const existingInCategory = await findMemoriesByCategory(userId, category, 50);

  let bestMatch = null;
  let bestScore = 0;

  for (const mem of existingInCategory) {
    if (mem.content.toLowerCase() === cleanContent.toLowerCase()) {
      bestMatch = mem;
      bestScore = 1;
      break;
    }
    const sim = computeTokenSimilarity(mem.content, cleanContent);
    if (sim > bestScore) {
      bestScore = sim;
      bestMatch = mem;
    }
  }

  // Respect manual user corrections: don't overwrite a user-edited memory with a lower-confidence AI extraction
  if (bestMatch && bestScore >= 0.72) {
    if (bestMatch.source === 'manual' && source === 'agent_extracted' && !verified) {
      return { action: 'preserved_manual', memory: bestMatch };
    }
    const updated = await updateMemoryRow(userId, bestMatch.id, {
      content: cleanContent,
      keywords,
      source,
      confidence: Math.max(bestMatch.confidence, confidence),
      importance: Math.max(bestMatch.importance, importance),
      verified: verified ? true : bestMatch.verified,
    });
    return { action: 'updated', memory: updated };
  }

  const created = await createMemoryRow({
    userId,
    category,
    content: cleanContent,
    keywords,
    source,
    confidence,
    importance,
    verified,
  });

  return { action: 'created', memory: created };
}

export async function retrieveRelevantMemories({ userId, query = '', categories = [], limit = 8 }) {
  const candidates = await findMemoryCandidates({ userId, categories, limit: 80 });
  if (candidates.length === 0) return [];

  const queryTokens = new Set(extractKeywords(query));
  const now = Date.now();

  const scored = candidates.map((mem) => {
    const memTokens = mem.keywords?.length ? mem.keywords : extractKeywords(mem.content);
    let overlap = 0;
    if (queryTokens.size > 0 && memTokens.length > 0) {
      let hits = 0;
      for (const token of memTokens) {
        if (queryTokens.has(token)) hits += 1;
      }
      overlap = hits / Math.max(1, Math.min(queryTokens.size, memTokens.length));
    }

    const importanceScore = (mem.importance || 5) / 10;
    const confidenceScore = mem.confidence ?? 0.8;
    const ageDays = Math.max(0, (now - new Date(mem.updatedAt).getTime()) / (1000 * 60 * 60 * 24));
    const recencyScore = Math.max(0, 1 - ageDays / 90);
    const verifiedBoost = mem.verified ? 0.06 : 0;

    const totalScore =
      queryTokens.size > 0
        ? overlap * 0.52 + importanceScore * 0.24 + confidenceScore * 0.1 + recencyScore * 0.08 + verifiedBoost
        : importanceScore * 0.45 + confidenceScore * 0.25 + recencyScore * 0.2 + verifiedBoost;

    return {
      ...mem,
      relevanceScore: Number(totalScore.toFixed(3)),
    };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return scored.slice(0, limit);
}

export async function listMemories({ userId, category, search, limit = 100 }) {
  return listMemoriesQuery({ userId, category, search, limit });
}

export async function updateMemoryById({ userId, memoryId, updates }) {
  const existing = await findMemoryById(userId, memoryId);
  if (!existing) {
    throw new AppError('Memory not found', 404, 'NOT_FOUND');
  }

  const patch = {};
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.content !== undefined) {
    const clean = updates.content.trim();
    patch.content = clean;
    patch.keywords = extractKeywords(clean);
    patch.source = 'manual';
    patch.verified = true;
    patch.confidence = updates.confidence ?? 1;
  }
  if (updates.importance !== undefined) patch.importance = updates.importance;
  if (updates.confidence !== undefined) patch.confidence = updates.confidence;
  if (updates.verified !== undefined) patch.verified = updates.verified;

  const updated = await updateMemoryRow(userId, memoryId, patch);
  if (!updated) {
    throw new AppError('Memory not found', 404, 'NOT_FOUND');
  }
  return updated;
}

export async function deleteMemoryById({ userId, memoryId }) {
  const deleted = await deleteMemoryRow(userId, memoryId);
  if (!deleted) {
    throw new AppError('Memory not found', 404, 'NOT_FOUND');
  }
  return deleted;
}

export async function deleteAllMemories({ userId, approvalId, confirmToken }) {
  let authorized = confirmToken === 'CLEAR_ALL_MEMORIES';

  if (!authorized && approvalId) {
    const approval = await findApprovedActionById(userId, approvalId, 'delete_all_memories');
    if (approval) authorized = true;
  }

  if (!authorized) {
    throw new AppError(
      'Explicit confirmation or approval is required before deleting all memories',
      403,
      'APPROVAL_REQUIRED'
    );
  }

  const deletedCount = await deleteAllMemoriesByUser(userId);
  return { deletedCount };
}
