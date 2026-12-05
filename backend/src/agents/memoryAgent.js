import { z } from 'zod';
import { generateStructuredJSON } from '../services/geminiService.js';
import { upsertMemory } from '../services/memoryService.js';
import { MEMORY_CATEGORIES } from '../repositories/memoryRepository.js';

const extractedFactsSchema = z.object({
  facts: z
    .array(
      z.object({
        category: z.enum(MEMORY_CATEGORIES),
        content: z.string().min(4).max(300),
        confidence: z.number().min(0.3).max(1),
        importance: z.number().int().min(1).max(10),
      })
    )
    .max(5),
});

export async function retrieveMemoriesForContext({ query, categories = [], limit = 8, runTool }) {
  return runTool('memorySearch', { query, categories, limit });
}

function deterministicFactScan(message) {
  const facts = [];
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  const timeMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:a day|per day|daily)/);
  if (timeMatch) {
    const mins = Math.round(Number(timeMatch[1]) * 60);
    facts.push({
      category: 'Preferences',
      content: `Available study/work time: ${mins} minutes per day`,
      confidence: 0.9,
      importance: 8,
    });
  }

  if (lower.includes('college') || lower.includes('university') || lower.includes('exam') || lower.includes('full-time job')) {
    facts.push({
      category: 'Limitations',
      content: `Schedule constraint mentioned: ${text.slice(0, 140)}`,
      confidence: 0.82,
      importance: 8,
    });
  }

  if (lower.includes('i know ') || lower.includes('experienced in') || lower.includes('familiar with')) {
    facts.push({
      category: 'Skills',
      content: `Skill context: ${text.slice(0, 140)}`,
      confidence: 0.85,
      importance: 7,
    });
  }

  return facts;
}

export async function extractAndPersistMemories({ user, message, skipAi = false, runTool = null }) {
  const lower = String(message || '').toLowerCase();
  const likelyContainsFacts =
    /\b(i am|i'm|my |prefer|habit|skill|know |college|job|only have|hours|minutes|deadline|want to|goal|limitation|constraint|always|never)\b/i.test(
      lower
    );

  if (!likelyContainsFacts) {
    return { extracted: 0, stored: [], mode: 'skipped_no_facts' };
  }

  let candidateFacts = [];
  let mode = 'deterministic';

  if (!skipAi) {
    const aiResult = await generateStructuredJSON({
      systemInstruction:
        'You are the LIFEOS Memory Agent. Extract ONLY durable personal facts, goals, skills, preferences, habits, or limitations explicitly stated by the user. Do NOT invent or assume unstated facts. Mark uncertain inferences with confidence <= 0.65.',
      prompt: `Extract durable facts from this user message:\n"${message}"\nValid categories: ${MEMORY_CATEGORIES.join(', ')}`,
      schema: extractedFactsSchema,
      user,
      maxOutputTokens: 450,
      temperature: 0.1,
    });

    if (aiResult.ok) {
      candidateFacts = aiResult.data.facts || [];
      mode = 'gemini_ai';
    }
  }

  if (candidateFacts.length === 0) {
    candidateFacts = deterministicFactScan(message);
  }

  const stored = [];
  for (const fact of candidateFacts) {
    // Do not silently convert uncertain AI inferences into confirmed facts
    const verified = fact.confidence >= 0.78;
    if (runTool) {
      const toolRes = await runTool('memoryStore', {
        action: 'upsert',
        category: fact.category,
        content: fact.content,
        source: 'agent_extracted',
        confidence: fact.confidence,
        importance: fact.importance,
        verified,
      });
      if (toolRes?.ok && toolRes.data?.memory) {
        stored.push({ action: toolRes.data.action, memory: toolRes.data.memory });
      }
    } else {
      const saved = await upsertMemory({
        userId: user.id || user._id,
        category: fact.category,
        content: fact.content,
        source: 'agent_extracted',
        confidence: fact.confidence,
        importance: fact.importance,
        verified,
      });
      stored.push({ action: saved.action, memory: saved.memory });
    }
  }

  return { extracted: stored.length, stored, mode };
}
