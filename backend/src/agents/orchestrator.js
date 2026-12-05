import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { z } from 'zod';
import {
  findRecentDuplicateRun,
  createAgentRunRow,
  insertAgentEvent,
  saveAgentRunState,
} from '../repositories/agentRunRepository.js';
import { findGoalById, listGoalsByUser } from '../repositories/goalRepository.js';
import { executeToolWithRetry } from '../tools/toolRegistry.js';
import { retrieveMemoriesForContext, extractAndPersistMemories } from './memoryAgent.js';
import { generatePersonalizedRoadmap } from './planningAgent.js';
import { executeRoadmapPersistence, createSensitiveApproval } from './executionAgent.js';
import { analyzeUserProgress } from './progressAgent.js';
import { adaptUserPlanAndTasks } from './adaptationAgent.js';
import { generateStructuredJSON } from '../services/geminiService.js';

export const agentEvents = new EventEmitter();
agentEvents.setMaxListeners(100);

const MAX_TOOL_CALLS_PER_RUN = 20;
const RUN_TIMEOUT_MS = 45000;

const coachingResponseSchema = z.object({
  summary: z.string().min(5).max(1200),
  recommendations: z.array(z.string().max(240)).max(5).default([]),
});

function emitRunEvent(runId, eventName, payload) {
  agentEvents.emit(String(runId), {
    event: eventName,
    data: payload,
    timestamp: new Date().toISOString(),
  });
}

function classifyIntent(requestText = '') {
  const lower = requestText.toLowerCase();

  if (/(delete all memories|clear all memories|wipe my memory|erase all memory)/.test(lower)) {
    return { intent: 'sensitive_delete_memories', sensitiveAction: 'delete_all_memories' };
  }
  if (/(delete.*goal|remove.*goal)/.test(lower)) {
    return { intent: 'sensitive_delete_goal', sensitiveAction: 'delete_important_goal' };
  }
  if (/(send email|email my|message my|post to|buy |purchase |pay |transfer \$)/.test(lower)) {
    return { intent: 'sensitive_external', sensitiveAction: 'external_communication' };
  }

  if (/(adapt|adjust|reschedule|missed|behind|overload|lighter|consistency)/.test(lower)) {
    return { intent: 'schedule_adaptation' };
  }
  if (/(what do you remember|my memories|memory|about me|recall)/.test(lower)) {
    return { intent: 'memory_query' };
  }
  if (/(progress|analyze|analytics|weekly|streak|completion|attention|how am i doing)/.test(lower)) {
    return { intent: 'progress_analysis' };
  }
  if (/(plan|roadmap|become|learn |day |days|month|months|study|create.*goal|schedule for)/.test(lower)) {
    return { intent: 'goal_planning' };
  }
  return { intent: 'general_coaching' };
}

function extractDurationDays(requestText = '') {
  const dayMatch = requestText.match(/(\d+)\s*[-\s]?days?/i);
  if (dayMatch) return Math.min(365, Math.max(7, Number(dayMatch[1])));
  const monthMatch = requestText.match(/(\d+)\s*[-\s]?months?/i);
  if (monthMatch) return Math.min(365, Math.max(14, Number(monthMatch[1]) * 30));
  const weekMatch = requestText.match(/(\d+)\s*[-\s]?weeks?/i);
  if (weekMatch) return Math.min(180, Math.max(7, Number(weekMatch[1]) * 7));
  return 30;
}

export async function runOrchestrator({ user, request, goalId = null, intentOverride = null }) {
  const userId = user.id || user._id;
  const cleanRequest = String(request || '').trim();
  const requestHash = crypto
    .createHash('sha256')
    .update(`${userId}:${cleanRequest.toLowerCase()}`)
    .digest('hex');

  const recentDuplicate = await findRecentDuplicateRun(userId, requestHash, 10000);
  if (recentDuplicate) {
    return { agentRun: recentDuplicate, deduplicated: true };
  }

  const classification = intentOverride ? { intent: intentOverride } : classifyIntent(cleanRequest);
  let agentRun = await createAgentRunRow({
    userId,
    request: cleanRequest,
    requestHash,
    intent: classification.intent,
  });

  const runId = String(agentRun.id);
  let stepCounter = 0;
  let toolCallCount = 0;

  const addStep = async (phase, agent, message, status = 'success', durationMs = 0) => {
    stepCounter += 1;
    const step = await insertAgentEvent({
      agentRunId: runId,
      userId,
      stepNumber: stepCounter,
      phase,
      agent,
      message,
      status,
      durationMs,
    });
    agentRun.steps.push(step);
    if (agent && agent !== 'Orchestrator' && !agentRun.agentsSelected.includes(agent)) {
      agentRun.agentsSelected.push(agent);
    }
    emitRunEvent(runId, 'step', step);
  };

  const runTool = async (toolName, input) => {
    if (toolCallCount >= MAX_TOOL_CALLS_PER_RUN) {
      throw new Error(`Maximum tool call limit (${MAX_TOOL_CALLS_PER_RUN}) reached for this run.`);
    }
    toolCallCount += 1;

    const result = await executeToolWithRetry({
      toolName,
      input,
      context: { userId, timezone: user.timezone || 'UTC' },
      maxRetries: 2,
    });

    agentRun.toolsUsed.push(result.record);
    emitRunEvent(runId, 'tool', result.record);

    if (!result.ok) {
      await addStep(
        'tool_error',
        'Execution Agent',
        `Tool ${toolName} failed: ${result.record.error}`,
        'error',
        result.record.durationMs
      );
    }
    return result;
  };

  try {
    const executionPromise = (async () => {
      await addStep('received', 'Orchestrator', `Orchestrator received request (${classification.intent}).`);

      if (classification.sensitiveAction) {
        await addStep(
          'approval_gate',
          'Execution Agent',
          `Sensitive action "${classification.sensitiveAction}" detected — pausing for explicit human approval.`,
          'warning'
        );

        let resolvedGoalId = goalId;
        if (classification.sensitiveAction === 'delete_important_goal' && !resolvedGoalId) {
          const userGoals = await listGoalsByUser(userId);
          const lowerReq = cleanRequest.toLowerCase();
          const matched = userGoals.find((g) => lowerReq.includes(g.title.toLowerCase()));
          if (matched) resolvedGoalId = String(matched.id);
        }

        const approval = await createSensitiveApproval({
          userId,
          agentRunId: agentRun.id,
          action: classification.sensitiveAction,
          description: `Approval requested for: "${cleanRequest}"`,
          payload: { request: cleanRequest, goalId: resolvedGoalId },
        });

        await runTool('reminderScheduler', {
          action: 'create_notification',
          title: 'Action Approval Required',
          message: `LIFEOS paused "${classification.sensitiveAction}" pending your approval.`,
          notificationType: 'approval',
          dedupeKey: `approval_${approval.id}`,
        });

        agentRun.status = 'awaiting_approval';
        agentRun.planningSummary = 'Paused at human-in-the-loop safety gate.';
        agentRun.result = {
          reply: `I have paused this request because "${classification.sensitiveAction}" is an irreversible or sensitive action. Please review and approve or reject it in your Approvals queue.`,
          approvalId: String(approval.id),
          requiresApproval: true,
        };
        agentRun.completedAt = new Date();
        agentRun = await saveAgentRunState(agentRun);
        emitRunEvent(runId, 'complete', { agentRun });
        return { agentRun };
      }

      // Step 1: Memory Agent retrieves relevant user memories
      await addStep('memory_retrieval', 'Memory Agent', 'Retrieving relevant long-term user memories.');
      const memRes = await retrieveMemoriesForContext({
        query: cleanRequest,
        limit: 8,
        runTool,
      });
      const memories = memRes?.data?.memories || [];
      await addStep(
        'memory_loaded',
        'Memory Agent',
        `Loaded ${memories.length} relevant memory record(s) from PostgreSQL.`
      );

      const memExtract = await extractAndPersistMemories({ user, message: cleanRequest, runTool });
      if (memExtract.extracted > 0) {
        await addStep(
          'memory_updated',
          'Memory Agent',
          `Extracted and stored ${memExtract.extracted} new memory fact(s).`
        );
      }

      // Step 2: Progress Agent retrieves real task & streak metrics
      await addStep('progress_check', 'Progress Agent', 'Calculating real task progress and consistency metrics.');
      const progressAnalysis = await analyzeUserProgress({ userId, timezone: user.timezone || 'UTC', days: 14, runTool });
      const stats = progressAnalysis.stats;

      let reply = '';
      let payload = {};

      if (classification.intent === 'memory_query') {
        agentRun.planningSummary = 'Retrieve and summarize stored user memories accurately.';
        if (memories.length === 0) {
          reply = 'I do not have any stored memories for your profile yet. Complete onboarding or add memories on the My Memory page.';
        } else {
          const grouped = memories
            .map((m) => `• [${m.category}] ${m.content} (confidence ${Math.round((m.confidence || 0.9) * 100)}%)`)
            .join('\n');
          reply = `Here is what I currently remember about you from PostgreSQL:\n${grouped}`;
        }
        payload = { memories };
      } else if (classification.intent === 'goal_planning') {
        const durationDays = extractDurationDays(cleanRequest);
        agentRun.planningSummary = `Build a personalized ${durationDays}-day roadmap and persist tasks & reminders.`;

        await addStep(
          'planning',
          'Planning Agent',
          `Generating personalized ${durationDays}-day roadmap respecting daily time budget (${user.profile?.dailyAvailableMinutes || 90} mins/day).`
        );

        let existingGoal = null;
        if (goalId) {
          existingGoal = await findGoalById(userId, goalId);
        }

        const roadmap = await generatePersonalizedRoadmap({
          user,
          goalTitle: existingGoal ? existingGoal.title : cleanRequest,
          goalDescription: cleanRequest,
          durationDays,
          memories,
          progressStats: stats,
        });

        if (roadmap.generationMode === 'deterministic_fallback') {
          agentRun.usedFallback = true;
        }

        await runTool('calculator', {
          operation: 'capacity_check',
          dailyAvailableMinutes: user.profile?.dailyAvailableMinutes || 90,
          durationDays,
          plannedTaskMinutes: (roadmap.dailyTasks || []).map((t) => Number(t.duration || 45)),
        });

        await addStep(
          'execution',
          'Execution Agent',
          `Persisting roadmap "${roadmap.planTitle}" and ${roadmap.dailyTasks.length} scheduled tasks.`
        );

        const executed = await executeRoadmapPersistence({
          user,
          goalTitle: existingGoal ? existingGoal.title : cleanRequest,
          goalDescription: cleanRequest,
          durationDays,
          roadmap,
          runTool,
          existingGoal,
        });

        await addStep(
          'verified',
          'Execution Agent',
          `Verified persistence: saved Goal, Plan v${executed.plan?.version || 1}, ${executed.tasksCreated} task(s), and reminder.`
        );

        reply = `Created your personalized roadmap **"${roadmap.planTitle}"**.\n\n${roadmap.summary}\n\n• **Milestones:** ${roadmap.milestones.length}\n• **Scheduled Tasks:** ${executed.tasksCreated} tasks saved to your Daily Planner\n• **Reminders:** Active reminder scheduled for your first session.`;
        payload = {
          goal: executed.goal,
          plan: executed.plan,
          tasksCreated: executed.tasksCreated,
          roadmap,
        };
      } else if (classification.intent === 'schedule_adaptation') {
        agentRun.planningSummary = 'Detect missed/overdue tasks and adapt upcoming schedule.';
        await addStep(
          'adaptation',
          'Adaptation Agent',
          'Analyzing missed tasks, completion rates, and active plans to rebalance schedule.'
        );

        const adapted = await adaptUserPlanAndTasks({
          user,
          progressStats: stats,
          memories,
          runTool,
          reasonHint: cleanRequest,
        });

        await addStep(
          'adaptation_complete',
          'Adaptation Agent',
          `Rescheduled ${adapted.rescheduledCount} task(s) and updated workload (${adapted.decision.strategy}).`
        );

        reply = `**Adaptation Diagnosis:** ${adapted.decision.diagnosis}\n\n**Plan Adjustment:** ${adapted.decision.explanation}\n\n• **Rescheduled Tasks:** ${adapted.rescheduledCount}\n• **Recommended Daily Target:** ${adapted.decision.recommendedDailyMinutes} mins/day`;
        payload = adapted;
      } else if (classification.intent === 'progress_analysis') {
        agentRun.planningSummary = 'Analyze completion rates, streaks, and goals needing attention.';
        const attentionGoals = [...(stats?.goalBreakdown || [])].sort(
          (a, b) => a.completionRate - b.completionRate
        );
        const topAttention = attentionGoals[0];

        reply = `${progressAnalysis.insights.join('\n')}${
          topAttention
            ? `\n\nGoal needing the most attention: **"${topAttention.title}"** (${topAttention.completionRate}% complete).`
            : ''
        }`;
        payload = { progress: stats, insights: progressAnalysis.insights };
      } else {
        agentRun.planningSummary = 'Provide memory-aware coaching grounded in goals and progress.';
        const activeGoals = await listGoalsByUser(userId, { status: 'active', limit: 5 });

        const aiCoach = await generateStructuredJSON({
          systemInstruction:
            'You are LIFEOS AI, an intelligent autonomous personal operating system. Give concise, practical, memory-grounded advice based strictly on the user data provided.',
          prompt: `User question: "${cleanRequest}"
Memories: ${memories.map((m) => `[${m.category}] ${m.content}`).join(' | ') || 'None'}
Active goals: ${activeGoals.map((g) => g.title).join(', ') || 'None'}
Progress: ${stats?.overallCompletionRate ?? 0}% completion, ${stats?.currentStreak ?? 0}d streak, ${stats?.overdueCount ?? 0} overdue tasks.
Return JSON: { summary, recommendations: string[] }`,
          schema: coachingResponseSchema,
          user,
          maxOutputTokens: 550,
          temperature: 0.3,
        });

        if (aiCoach.ok) {
          const recs = aiCoach.data.recommendations.length
            ? `\n\nRecommended next actions:\n${aiCoach.data.recommendations.map((r) => `• ${r}`).join('\n')}`
            : '';
          reply = `${aiCoach.data.summary}${recs}`;
          payload = aiCoach.data;
        } else {
          agentRun.usedFallback = true;
          const goalNames = activeGoals.map((g) => g.title).join(', ') || 'your active priorities';
          reply = `Based on your current data (${stats?.overallCompletionRate ?? 0}% completion, ${stats?.currentStreak ?? 0}-day streak, ${stats?.overdueCount ?? 0} overdue tasks), focus on ${goalNames} in ${user.profile?.dailyAvailableMinutes || 90}-minute daily blocks.`;
          payload = { fallbackReason: aiCoach.fallbackReason, stats };
        }
      }

      agentRun.status = 'completed';
      agentRun.result = { reply, ...payload };
      agentRun.completedAt = new Date();
      await addStep('completed', 'Orchestrator', 'Execution completed and verified.');
      agentRun = await saveAgentRunState(agentRun);

      emitRunEvent(runId, 'complete', { agentRun });
      return { agentRun };
    })();

    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error(`Orchestrator run timed out after ${RUN_TIMEOUT_MS}ms`)),
        RUN_TIMEOUT_MS
      );
    });

    try {
      return await Promise.race([executionPromise, timeoutPromise]);
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    agentRun.status = 'failed';
    agentRun.error = error.message || 'Orchestrator failure';
    agentRun.completedAt = new Date();
    const failStep = await insertAgentEvent({
      agentRunId: runId,
      userId,
      stepNumber: stepCounter + 1,
      phase: 'failed',
      agent: 'Orchestrator',
      message: agentRun.error,
      status: 'error',
      durationMs: 0,
    }).catch(() => ({
      stepNumber: stepCounter + 1,
      phase: 'failed',
      agent: 'Orchestrator',
      message: agentRun.error,
      status: 'error',
      durationMs: 0,
      timestamp: new Date(),
    }));
    agentRun.steps.push(failStep);
    agentRun = await saveAgentRunState(agentRun).catch(() => agentRun);
    emitRunEvent(runId, 'error', { error: agentRun.error, agentRun });
    return { agentRun };
  }
}
