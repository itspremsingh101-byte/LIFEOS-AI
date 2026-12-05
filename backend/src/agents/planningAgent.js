import { z } from 'zod';
import { generateStructuredJSON } from '../services/geminiService.js';

const generatedPlanSchema = z.object({
  planTitle: z.string().min(3).max(200),
  summary: z.string().min(10).max(1200),
  goalCategory: z.enum(['study', 'career', 'fitness', 'finance', 'productivity', 'personal']).default('career'),
  milestones: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        description: z.string().max(400).default(''),
        targetDayOffset: z.number().int().min(1).max(365),
      })
    )
    .min(2)
    .max(8),
  weeklyTargets: z
    .array(
      z.object({
        week: z.number().int().min(1).max(52),
        target: z.string().min(3).max(240),
        estimatedHours: z.number().min(1).max(80),
      })
    )
    .min(1)
    .max(12),
  dailyTasks: z
    .array(
      z.object({
        dayOffset: z.number().int().min(0).max(60),
        title: z.string().min(3).max(200),
        description: z.string().max(600).default(''),
        duration: z.number().int().min(10).max(240),
        priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
        focusArea: z.string().max(100).default('Core'),
      })
    )
    .min(3)
    .max(21),
});

function inferCategory(text = '') {
  const lower = text.toLowerCase();
  if (/(dsa|study|exam|course|college|learn|python|javascript|math|algorithm|degree)/.test(lower)) return 'study';
  if (/(full-stack|developer|job|career|interview|portfolio|resume|software|engineer)/.test(lower)) return 'career';
  if (/(fitness|workout|run|gym|weight|health|sleep|diet)/.test(lower)) return 'fitness';
  if (/(finance|save|budget|invest|money|debt)/.test(lower)) return 'finance';
  if (/(habit|focus|productivity|routine|morning)/.test(lower)) return 'productivity';
  return 'career';
}

function deterministicFallbackPlan({ goalTitle, durationDays = 30, dailyMinutes = 90, memories = [] }) {
  const category = inferCategory(goalTitle);
  const lower = goalTitle.toLowerCase();
  const safeDaily = Math.min(180, Math.max(25, dailyMinutes || 90));
  const sessionMinutes = Math.min(60, Math.max(25, Math.round(safeDaily * 0.65)));

  const hasLimitations = memories.some((m) => m.category === 'Limitations');
  const constraintNote = hasLimitations
    ? 'Balanced around your existing schedule constraints and energy limits.'
    : 'Structured into realistic daily blocks.';

  let topics = [
    'Core foundations & environment setup',
    'Guided practice & core concepts',
    'Hands-on mini-project implementation',
    'Review, testing & weak-spot reinforcement',
    'Capstone build & milestone verification',
  ];

  if (lower.includes('full-stack') || lower.includes('web') || lower.includes('react') || lower.includes('node')) {
    topics = [
      'Semantic HTML, modern CSS & responsive layouts',
      'JavaScript ES6+, async patterns & DOM mastery',
      'React components, hooks & state management',
      'Node.js, Express REST APIs & JWT authentication',
      'PostgreSQL schemas, indexing & full-stack integration',
      'Automated testing, error handling & deployment',
    ];
  } else if (lower.includes('dsa') || lower.includes('algorithm') || lower.includes('interview')) {
    topics = [
      'Time/Space complexity & Arrays/Strings patterns',
      'Hashing, Two Pointers & Sliding Window problems',
      'Linked Lists, Stacks & Queues implementation',
      'Recursion, Trees & Binary Search Trees',
      'Graphs, BFS/DFS & Shortest Path drills',
      'Dynamic Programming & timed mock review',
    ];
  } else if (category === 'fitness') {
    topics = [
      'Baseline mobility & warm-up routine',
      'Zone-2 cardio & endurance session',
      'Full-body compound strength circuit',
      'Core stability & active recovery walk',
      'Progressive overload & weekly check-in',
    ];
  }

  const totalWeeks = Math.max(2, Math.min(12, Math.round(durationDays / 7)));
  const milestones = [
    {
      title: `Phase 1: Foundations for ${goalTitle.slice(0, 60)}`,
      description: 'Complete core fundamentals and establish daily rhythm.',
      targetDayOffset: Math.max(2, Math.round(durationDays * 0.3)),
    },
    {
      title: 'Phase 2: Applied Practice & Core Execution',
      description: 'Build practical fluency through real exercises and milestones.',
      targetDayOffset: Math.max(4, Math.round(durationDays * 0.65)),
    },
    {
      title: 'Phase 3: Integration, Review & Final Delivery',
      description: 'Validate mastery, resolve weak areas, and finalize outcome.',
      targetDayOffset: Math.max(7, durationDays),
    },
  ];

  const weeklyTargets = Array.from({ length: Math.min(6, totalWeeks) }, (_, idx) => ({
    week: idx + 1,
    target: topics[idx % topics.length],
    estimatedHours: Math.max(2, Math.round((safeDaily * 5) / 60)),
  }));

  // Generate up to first 10 actionable daily tasks starting today (bounded by durationDays)
  const taskCount = Math.min(10, Math.max(3, durationDays));
  const dailyTasks = Array.from({ length: taskCount }, (_, i) => {
    const topic = topics[i % topics.length];
    return {
      dayOffset: i,
      title: `Day ${i + 1}: ${topic}`,
      description: `Focused ${sessionMinutes}-min session toward "${goalTitle}". ${constraintNote}`,
      duration: sessionMinutes,
      priority: i < 3 ? 'high' : 'medium',
      focusArea: topic.split('&')[0].trim().slice(0, 40),
    };
  });

  return {
    planTitle: `${durationDays}-Day Roadmap: ${goalTitle.slice(0, 120)}`,
    summary: `Personalized ${durationDays}-day execution roadmap targeting ${safeDaily} mins/day. ${constraintNote}`,
    goalCategory: category,
    milestones,
    weeklyTargets,
    dailyTasks,
    generationMode: 'deterministic_fallback',
  };
}

export async function generatePersonalizedRoadmap({
  user,
  goalTitle,
  goalDescription = '',
  durationDays = 30,
  memories = [],
  progressStats = null,
}) {
  const dailyMinutes = user?.profile?.dailyAvailableMinutes || 90;
  const memoryBlock =
    memories.length > 0
      ? memories.map((m) => `- [${m.category}] ${m.content}`).join('\n')
      : '- No prior memories recorded yet.';

  const progressLine = progressStats
    ? `Recent completion rate: ${progressStats.overallCompletionRate}%, streak: ${progressStats.currentStreak}d, overdue tasks: ${progressStats.overdueCount}.`
    : 'New plan with no task history yet.';

  const aiResult = await generateStructuredJSON({
    systemInstruction:
      'You are the LIFEOS Planning Agent. Create realistic, actionable roadmaps grounded in the user memories, constraints, and daily available minutes. Never exceed their daily time budget. Return valid JSON only.',
    prompt: `Goal: "${goalTitle}"
Additional context: "${goalDescription}"
Target timeframe: ${durationDays} days
Daily time budget: ${dailyMinutes} minutes/day
Learning style: ${user?.profile?.learningStyle || 'Balanced'}
Work/study hours: ${user?.profile?.studyOrWorkHours || 'Flexible'}
Relevant User Memories:
${memoryBlock}
Progress Context: ${progressLine}

Return JSON with:
- planTitle (string)
- summary (string)
- goalCategory ("study"|"career"|"fitness"|"finance"|"productivity"|"personal")
- milestones (3-5 items with title, description, targetDayOffset)
- weeklyTargets (2-6 items with week, target, estimatedHours)
- dailyTasks (8-12 concrete tasks for dayOffset 0..11 with title, description, duration in minutes <= ${dailyMinutes}, priority, focusArea)`,
    schema: generatedPlanSchema,
    user,
    maxOutputTokens: 2200,
    temperature: 0.3,
  });

  if (aiResult.ok) {
    return {
      ...aiResult.data,
      generationMode: 'gemini_ai',
    };
  }

  return {
    ...deterministicFallbackPlan({
      goalTitle,
      durationDays,
      dailyMinutes,
      memories,
    }),
    fallbackReason: aiResult.fallbackReason,
  };
}
