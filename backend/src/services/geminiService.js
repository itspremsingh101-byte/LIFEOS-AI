import { env } from '../config/env.js';
import { updateUserAutomationState } from '../repositories/userRepository.js';

const MAX_DAILY_AI_CALLS = 60;
const TRANSIENT_HTTP_CODES = new Set([429, 500, 502, 503, 504]);
const MODEL_FALLBACK_CHAIN = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildModelCandidates(preferredModel) {
  const raw = [preferredModel, ...MODEL_FALLBACK_CHAIN].filter(Boolean);
  return [...new Set(raw)];
}

function extractResponseText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();
}

function extractJsonString(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return '';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function checkAndIncrementQuota(user) {
  if (!user) return { allowed: true };
  const today = new Date().toISOString().slice(0, 10);
  const currentState = user.automationState || {};
  const count = currentState.aiUsageDate === today ? currentState.aiCallsToday || 0 : 0;

  if (count >= MAX_DAILY_AI_CALLS) {
    return { allowed: false, remaining: 0 };
  }

  const nextState = {
    ...currentState,
    aiUsageDate: today,
    aiCallsToday: count + 1,
  };
  user.automationState = nextState;
  await updateUserAutomationState(user.id || user._id, nextState).catch(() => {});
  return { allowed: true, remaining: MAX_DAILY_AI_CALLS - (count + 1) };
}

export async function generateStructuredJSON({
  systemInstruction,
  prompt,
  schema,
  user = null,
  maxOutputTokens = 1400,
  temperature = 0.25,
  timeoutMs = 18000,
  maxRetries = 2,
}) {
  if (!env.geminiApiKey || env.geminiApiKey.includes('your_gemini_api_key')) {
    return {
      ok: false,
      fallbackReason: 'GEMINI_API_KEY not configured',
      data: null,
    };
  }

  const quota = await checkAndIncrementQuota(user);
  if (!quota.allowed) {
    return {
      ok: false,
      fallbackReason: 'Daily per-user AI quota reached',
      data: null,
    };
  }

  const candidates = buildModelCandidates(env.geminiModel || 'gemini-3.5-flash-lite');
  let lastReason = 'Gemini request failed';

  for (const model of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    let modelDeprecatedOrMissing = false;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature,
              maxOutputTokens,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          lastReason =
            response.status === 429
              ? 'Gemini rate limit exceeded (429)'
              : response.status === 503
                ? 'Gemini service temporarily unavailable (503)'
                : `Gemini API HTTP ${response.status}: ${errBody.slice(0, 180)}`;

          if (response.status === 404) {
            modelDeprecatedOrMissing = true;
            break;
          }

          if (TRANSIENT_HTTP_CODES.has(response.status) && attempt < maxRetries) {
            const backoffMs = Math.min(2400, 400 * (2 ** attempt) + Math.floor(Math.random() * 150));
            await sleep(backoffMs);
            continue;
          }

          return { ok: false, fallbackReason: lastReason, data: null };
        }

        const payload = await response.json();
        const rawText = extractResponseText(payload);
        const jsonCandidate = extractJsonString(rawText);

        if (!jsonCandidate) {
          lastReason = 'Empty Gemini response';
          if (attempt < maxRetries) {
            await sleep(350);
            continue;
          }
          return { ok: false, fallbackReason: lastReason, data: null };
        }

        let parsedJson;
        try {
          parsedJson = JSON.parse(jsonCandidate);
        } catch {
          lastReason = 'Invalid JSON returned by Gemini';
          if (attempt < maxRetries) {
            await sleep(350);
            continue;
          }
          return { ok: false, fallbackReason: lastReason, data: null };
        }

        if (schema) {
          const validated = schema.safeParse(parsedJson);
          if (!validated.success) {
            return {
              ok: false,
              fallbackReason: `Schema validation failed: ${validated.error.issues[0]?.message || 'invalid shape'}`,
              data: null,
            };
          }
          return {
            ok: true,
            model,
            data: validated.data,
            usage: payload?.usageMetadata || null,
          };
        }

        return {
          ok: true,
          model,
          data: parsedJson,
          usage: payload?.usageMetadata || null,
        };
      } catch (error) {
        lastReason = error.name === 'AbortError' ? 'Gemini request timed out' : error.message;
        if (attempt < maxRetries) {
          const backoffMs = Math.min(2400, 400 * (2 ** attempt) + Math.floor(Math.random() * 150));
          await sleep(backoffMs);
          continue;
        }
        return { ok: false, fallbackReason: lastReason, data: null };
      } finally {
        clearTimeout(timer);
      }
    }

    if (!modelDeprecatedOrMissing) {
      break;
    }
  }

  return { ok: false, fallbackReason: lastReason, data: null };
}
