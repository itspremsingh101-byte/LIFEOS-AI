import { z } from 'zod';
import { generateStructuredJSON } from './geminiService.js';

const extractedOnboardingSchema = z.object({
  preferredName: z.string().min(1).max(80),
  professionOrEducation: z.string().max(160).default(''),
  primaryGoals: z.array(z.string()).max(6).default([]),
  secondaryGoals: z.array(z.string()).max(6).default([]),
  interests: z.array(z.string()).max(12).default([]),
  skills: z.array(z.string()).max(12).default([]),
  dailyAvailableMinutes: z.number().int().min(15).max(720).default(90),
  studyOrWorkHours: z.string().max(120).default(''),
  learningStyle: z.string().max(120).default(''),
  existingHabits: z.array(z.string()).max(10).default([]),
  limitations: z.array(z.string()).max(10).default([]),
});

function deterministicExtract({ narrative, fallbackName }) {
  const text = String(narrative || '');
  const lower = text.toLowerCase();

  let dailyAvailableMinutes = 90;
  const hourMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)/);
  const minMatch = lower.match(/(\d+)\s*(?:minutes?|mins?)/);
  if (hourMatch) {
    dailyAvailableMinutes = Math.min(720, Math.max(15, Math.round(Number(hourMatch[1]) * 60)));
  } else if (minMatch) {
    dailyAvailableMinutes = Math.min(720, Math.max(15, Number(minMatch[1])));
  }

  const nameMatch = text.match(/(?:i am|i'm|call me|my name is)\s+([A-Z][a-zA-Z]{1,30})/i);
  const preferredName = nameMatch ? nameMatch[1] : fallbackName || 'User';

  const sentences = text
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  const primaryGoals = [];
  const limitations = [];
  const skills = [];

  for (const s of sentences) {
    const sl = s.toLowerCase();
    if (sl.includes('want to') || sl.includes('goal') || sl.includes('become') || sl.includes('prepare') || sl.includes('build')) {
      primaryGoals.push(s.slice(0, 180));
    } else if (sl.includes('limit') || sl.includes('busy') || sl.includes('college') || sl.includes('job') || sl.includes('only') || sl.includes('constraint')) {
      limitations.push(s.slice(0, 150));
    } else if (sl.includes('know') || sl.includes('experience') || sl.includes('skill') || sl.includes('familiar')) {
      skills.push(s.slice(0, 100));
    }
  }

  if (primaryGoals.length === 0 && sentences.length > 0) {
    primaryGoals.push(sentences[0].slice(0, 180));
  }

  let learningStyle = 'Hands-on practice';
  if (lower.includes('video') || lower.includes('visual')) learningStyle = 'Visual & video-based';
  else if (lower.includes('read') || lower.includes('book') || lower.includes('doc')) learningStyle = 'Reading & documentation';
  else if (lower.includes('project') || lower.includes('build')) learningStyle = 'Project-based learning';

  return {
    preferredName,
    professionOrEducation: lower.includes('student') || lower.includes('college') ? 'Student' : '',
    primaryGoals: primaryGoals.slice(0, 4),
    secondaryGoals: [],
    interests: [],
    skills: skills.slice(0, 6),
    dailyAvailableMinutes,
    studyOrWorkHours: lower.includes('evening') ? 'Evenings' : lower.includes('morning') ? 'Mornings' : 'Flexible',
    learningStyle,
    existingHabits: [],
    limitations: limitations.slice(0, 5),
    extractionMode: 'deterministic_fallback',
  };
}

export async function extractOnboardingProfile({ narrative, fallbackName, timezone }) {
  const aiResult = await generateStructuredJSON({
    systemInstruction:
      'You are the LIFEOS AI Onboarding Extractor. Extract ONLY facts explicitly stated by the user into the exact JSON schema. NEVER invent skills, goals, habits, or limitations not grounded in the user input. Keep values concise.',
    prompt: `User narrative (timezone: ${timezone || 'UTC'}, account name: ${fallbackName}):\n"""\n${narrative}\n"""\nReturn JSON with keys: preferredName, professionOrEducation, primaryGoals, secondaryGoals, interests, skills, dailyAvailableMinutes (number), studyOrWorkHours, learningStyle, existingHabits, limitations.`,
    schema: extractedOnboardingSchema,
    maxOutputTokens: 700,
    temperature: 0.1,
  });

  if (aiResult.ok) {
    return {
      ...aiResult.data,
      timezone: timezone || 'UTC',
      extractionMode: 'gemini_ai',
    };
  }

  return {
    ...deterministicExtract({ narrative, fallbackName }),
    timezone: timezone || 'UTC',
    fallbackReason: aiResult.fallbackReason,
  };
}
