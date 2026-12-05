import { z } from 'zod';
import {
  retrieveRelevantMemories,
  upsertMemory,
  updateMemoryById,
  deleteMemoryById,
} from '../services/memoryService.js';
import { computeUserProgress } from '../services/progressService.js';
import { MEMORY_CATEGORIES } from '../repositories/memoryRepository.js';
import {
  listGoalsByUser,
  createGoalWithMilestones,
  updateGoalWithMilestones,
} from '../repositories/goalRepository.js';
import {
  createTaskRow,
  createTasksBatch,
  listTasksByUser,
  updateTaskRow,
} from '../repositories/taskRepository.js';
import {
  findActivePlan,
  saveVersionedPlan,
  updatePlanRow,
} from '../repositories/planRepository.js';
import {
  findPendingReminderByDedupe,
  createReminderRow,
  findDueReminders,
  findNotificationByDedupe,
  createNotificationRow,
} from '../repositories/opsRepository.js';

export const toolRegistry = {
  memorySearch: {
    name: 'memorySearch',
    description: 'Search long-term user memories in PostgreSQL ranked by relevance, importance, confidence, and recency.',
    inputSchema: z.object({
      query: z.string().default(''),
      categories: z.array(z.enum(MEMORY_CATEGORIES)).optional().default([]),
      limit: z.number().int().min(1).max(20).optional().default(8),
    }),
    outputSchema: z.object({
      count: z.number(),
      memories: z.array(z.any()),
    }),
    async execute(input, context) {
      const memories = await retrieveRelevantMemories({
        userId: context.userId,
        query: input.query,
        categories: input.categories,
        limit: input.limit,
      });
      return {
        data: { count: memories.length, memories },
        summary: `Retrieved ${memories.length} relevant memory record(s)`,
      };
    },
  },

  memoryStore: {
    name: 'memoryStore',
    description: 'Store, update, or delete user-owned long-term memories in PostgreSQL.',
    inputSchema: z.object({
      action: z.enum(['upsert', 'update', 'delete']).default('upsert'),
      memoryId: z.string().optional(),
      category: z.enum(MEMORY_CATEGORIES).optional(),
      content: z.string().min(2).max(1000).optional(),
      source: z.enum(['onboarding', 'user_chat', 'manual', 'agent_extracted', 'system']).optional().default('agent_extracted'),
      confidence: z.number().min(0).max(1).optional().default(0.9),
      importance: z.number().int().min(1).max(10).optional().default(6),
      verified: z.boolean().optional().default(true),
      updates: z.record(z.any()).optional(),
    }),
    outputSchema: z.object({
      action: z.string(),
    }),
    async execute(input, context) {
      if (input.action === 'upsert') {
        if (!input.category || !input.content) {
          throw new Error('category and content are required for memoryStore upsert');
        }
        const saved = await upsertMemory({
          userId: context.userId,
          category: input.category,
          content: input.content,
          source: input.source,
          confidence: input.confidence,
          importance: input.importance,
          verified: input.verified,
        });
        return {
          data: { action: saved.action, memory: saved.memory },
          summary: `${saved.action === 'created' ? 'Stored' : 'Updated'} [${input.category}] memory`,
        };
      }

      if (input.action === 'update') {
        if (!input.memoryId) throw new Error('memoryId is required for update');
        const updated = await updateMemoryById({
          userId: context.userId,
          memoryId: input.memoryId,
          updates: input.updates || {},
        });
        return {
          data: { action: 'updated', memory: updated },
          summary: `Updated memory "${updated.content.slice(0, 40)}"`,
        };
      }

      if (input.action === 'delete') {
        if (!input.memoryId) throw new Error('memoryId is required for delete');
        const deleted = await deleteMemoryById({
          userId: context.userId,
          memoryId: input.memoryId,
        });
        return {
          data: { action: 'deleted', deletedId: deleted.id },
          summary: `Deleted memory ${deleted.id}`,
        };
      }

      throw new Error(`Unsupported memoryStore action: ${input.action}`);
    },
  },

  goalManager: {
    name: 'goalManager',
    description: 'List, create, or update user-owned goals and milestones in PostgreSQL.',
    inputSchema: z.object({
      action: z.enum(['list', 'create', 'update']),
      status: z.enum(['active', 'paused', 'completed', 'archived']).optional(),
      goalId: z.string().optional(),
      goal: z
        .object({
          title: z.string().min(2).max(200),
          description: z.string().max(2000).optional().default(''),
          category: z.enum(['study', 'career', 'fitness', 'finance', 'productivity', 'personal']).optional().default('career'),
          deadline: z.string().or(z.date()).nullable().optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('high'),
          status: z.enum(['active', 'paused', 'completed', 'archived']).optional().default('active'),
          weeklyTargetMinutes: z.number().int().min(30).max(4200).optional().default(300),
          milestones: z.array(z.any()).optional().default([]),
        })
        .optional(),
      updates: z.record(z.any()).optional(),
    }),
    outputSchema: z.object({
      action: z.string(),
    }),
    async execute(input, context) {
      if (input.action === 'list') {
        const goals = await listGoalsByUser(context.userId, { status: input.status || null });
        return {
          data: { action: 'list', goals, count: goals.length },
          summary: `Loaded ${goals.length} goal(s)`,
        };
      }

      if (input.action === 'create') {
        if (!input.goal) throw new Error('goal payload is required for create');
        const created = await createGoalWithMilestones({
          userId: context.userId,
          ...input.goal,
        });
        return {
          data: { action: 'create', goal: created },
          summary: `Created goal "${created.title}" (${created.milestones.length} milestones)`,
        };
      }

      if (input.action === 'update') {
        if (!input.goalId) throw new Error('goalId is required for update');
        const updated = await updateGoalWithMilestones(context.userId, input.goalId, input.updates || {});
        if (!updated) throw new Error('Goal not found or access denied');
        return {
          data: { action: 'update', goal: updated },
          summary: `Updated goal "${updated.title}"`,
        };
      }

      throw new Error(`Unsupported goalManager action: ${input.action}`);
    },
  },

  calculator: {
    name: 'calculator',
    description: 'Perform deterministic schedule bandwidth checks and safe arithmetic calculations.',
    inputSchema: z.object({
      operation: z.enum(['capacity_check', 'arithmetic']).default('capacity_check'),
      dailyAvailableMinutes: z.number().min(5).max(720).optional().default(90),
      durationDays: z.number().int().min(1).max(365).optional().default(30),
      plannedTaskMinutes: z.array(z.number().min(1).max(600)).optional().default([]),
      expression: z.string().max(120).optional(),
    }),
    outputSchema: z.object({
      operation: z.string(),
    }),
    async execute(input) {
      if (input.operation === 'arithmetic') {
        const result = evaluateSafeArithmetic(input.expression || '0');
        return {
          data: { operation: 'arithmetic', expression: input.expression, result },
          summary: `${input.expression} = ${result}`,
        };
      }

      const totalCapacityMinutes = input.dailyAvailableMinutes * input.durationDays;
      const totalPlannedMinutes = input.plannedTaskMinutes.reduce((sum, n) => sum + n, 0);
      const avgMinutesPerTask =
        input.plannedTaskMinutes.length > 0
          ? Math.round(totalPlannedMinutes / input.plannedTaskMinutes.length)
          : Math.min(60, Math.round(input.dailyAvailableMinutes * 0.65));
      const weeklyCapacityMinutes = input.dailyAvailableMinutes * 7;

      return {
        data: {
          operation: 'capacity_check',
          dailyAvailableMinutes: input.dailyAvailableMinutes,
          weeklyCapacityMinutes,
          totalCapacityMinutes,
          totalPlannedMinutes,
          avgMinutesPerTask,
          feasible: totalPlannedMinutes <= totalCapacityMinutes,
        },
        summary: `Capacity ${input.dailyAvailableMinutes}m/day (${weeklyCapacityMinutes}m/wk), planned ${totalPlannedMinutes}m across ${input.plannedTaskMinutes.length} task(s)`,
      };
    },
  },

  calculateProgress: {
    name: 'calculateProgress',
    description: 'Deterministically compute completion rates, streaks, overdue tasks, and weekly trends from PostgreSQL tasks.',
    inputSchema: z.object({
      days: z.number().int().min(1).max(90).optional().default(14),
    }),
    outputSchema: z.object({
      overallCompletionRate: z.number(),
      currentStreak: z.number(),
      overdueCount: z.number(),
    }),
    async execute(input, context) {
      const stats = await computeUserProgress({
        userId: context.userId,
        days: input.days,
        timezone: context.timezone,
      });
      return {
        data: stats,
        summary: `Completion ${stats.overallCompletionRate}%, streak ${stats.currentStreak}d, overdue ${stats.overdueCount}, missed ${stats.missedCount}`,
      };
    },
  },

  taskManager: {
    name: 'taskManager',
    description: 'Create, batch-create, read, update, or complete real tasks in PostgreSQL.',
    inputSchema: z.object({
      action: z.enum(['create', 'create_batch', 'get', 'update', 'complete']),
      taskId: z.string().optional(),
      task: z
        .object({
          goalId: z.string().nullable().optional(),
          planId: z.string().nullable().optional(),
          title: z.string().min(2).max(240),
          description: z.string().max(1500).optional().default(''),
          duration: z.number().int().min(5).max(600).optional().default(45),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
          dueDate: z.string().or(z.date()).optional(),
          source: z.enum(['manual', 'agent', 'adaptation', 'automation']).optional().default('agent'),
        })
        .optional(),
      tasks: z.array(z.any()).optional(),
      updates: z.record(z.any()).optional(),
      statusFilter: z.string().optional(),
    }),
    outputSchema: z.object({
      action: z.string(),
    }),
    async execute(input, context) {
      const { action } = input;
      if (action === 'create') {
        const t = input.task;
        if (!t) throw new Error('task payload is required');
        const created = await createTaskRow({
          userId: context.userId,
          goalId: t.goalId || null,
          planId: t.planId || null,
          title: t.title,
          description: t.description || '',
          duration: t.duration || 45,
          priority: t.priority || 'medium',
          dueDate: t.dueDate ? new Date(t.dueDate) : new Date(),
          status: 'pending',
          source: t.source || 'agent',
        });
        return {
          data: { action, task: created },
          summary: `Created task "${created.title}"`,
        };
      }

      if (action === 'create_batch') {
        const items = Array.isArray(input.tasks) ? input.tasks : [];
        if (items.length === 0) {
          return { data: { action, tasks: [], count: 0 }, summary: 'No tasks to create' };
        }
        const inserted = await createTasksBatch(context.userId, items);
        return {
          data: { action, tasks: inserted, count: inserted.length },
          summary: `Created ${inserted.length} task(s) in PostgreSQL`,
        };
      }

      if (action === 'get') {
        const tasks = await listTasksByUser(context.userId, {
          status: input.statusFilter || undefined,
          limit: 50,
          populateGoal: false,
        });
        return {
          data: { action, tasks, count: tasks.length },
          summary: `Loaded ${tasks.length} task(s)`,
        };
      }

      if (action === 'update') {
        if (!input.taskId) throw new Error('taskId is required for update');
        const updated = await updateTaskRow(context.userId, input.taskId, input.updates || {});
        if (!updated) throw new Error('Task not found or access denied');
        return {
          data: { action, task: updated },
          summary: `Updated task "${updated.title}"`,
        };
      }

      if (action === 'complete') {
        if (!input.taskId) throw new Error('taskId is required for complete');
        const completed = await updateTaskRow(context.userId, input.taskId, {
          status: 'completed',
          completedAt: new Date(),
        });
        if (!completed) throw new Error('Task not found or access denied');
        return {
          data: { action, task: completed },
          summary: `Marked "${completed.title}" completed`,
        };
      }

      throw new Error(`Unsupported taskManager action: ${action}`);
    },
  },

  reminderScheduler: {
    name: 'reminderScheduler',
    description: 'Create real task reminders, query due reminders, and persist in-app notifications.',
    inputSchema: z.object({
      action: z.enum(['create_reminder', 'get_due_reminders', 'create_notification']),
      taskId: z.string().nullable().optional(),
      title: z.string().max(200).optional(),
      message: z.string().max(1000).optional(),
      scheduledAt: z.string().or(z.date()).optional(),
      timezone: z.string().optional(),
      notificationType: z
        .enum([
          'daily_plan',
          'reminder',
          'missed_task',
          'weekly_report',
          'milestone',
          'adaptation',
          'approval',
          'system',
        ])
        .optional()
        .default('reminder'),
      dedupeKey: z.string().optional(),
    }),
    outputSchema: z.object({
      action: z.string(),
    }),
    async execute(input, context) {
      if (input.action === 'create_reminder') {
        if (input.dedupeKey) {
          const existing = await findPendingReminderByDedupe(context.userId, input.dedupeKey);
          if (existing) {
            return {
              data: { action: input.action, reminder: existing, deduplicated: true },
              summary: `Reused existing pending reminder "${existing.title}"`,
            };
          }
        }
        const reminder = await createReminderRow({
          userId: context.userId,
          taskId: input.taskId || null,
          title: input.title || 'Scheduled LIFEOS Reminder',
          message: input.message || '',
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : new Date(Date.now() + 60 * 60 * 1000),
          timezone: input.timezone || context.timezone || 'UTC',
          status: 'pending',
          dedupeKey: input.dedupeKey || '',
        });
        return {
          data: { action: input.action, reminder },
          summary: `Scheduled reminder "${reminder.title}"`,
        };
      }

      if (input.action === 'get_due_reminders') {
        const due = await findDueReminders(context.userId);
        return {
          data: { action: input.action, reminders: due, count: due.length },
          summary: `Found ${due.length} due reminder(s)`,
        };
      }

      if (input.action === 'create_notification') {
        if (input.dedupeKey) {
          const existingNotif = await findNotificationByDedupe(context.userId, input.dedupeKey);
          if (existingNotif) {
            return {
              data: { action: input.action, notification: existingNotif, deduplicated: true },
              summary: `Skipped duplicate notification "${existingNotif.title}"`,
            };
          }
        }
        const notification = await createNotificationRow({
          userId: context.userId,
          title: input.title || 'LIFEOS Update',
          message: input.message || 'Check your daily plan.',
          type: input.notificationType || 'system',
          dedupeKey: input.dedupeKey || '',
        });
        return {
          data: { action: input.action, notification },
          summary: `Created notification "${notification.title}"`,
        };
      }

      throw new Error(`Unsupported reminderScheduler action: ${input.action}`);
    },
  },

  planSaver: {
    name: 'planSaver',
    description: 'Save, version-update, or retrieve active structured plans in PostgreSQL.',
    inputSchema: z.object({
      action: z.enum(['save_plan', 'update_plan', 'get_active_plan']),
      goalId: z.string().nullable().optional(),
      planId: z.string().optional(),
      title: z.string().max(200).optional(),
      summary: z.string().max(2000).optional(),
      startDate: z.string().or(z.date()).optional(),
      endDate: z.string().or(z.date()).optional(),
      tasks: z.array(z.any()).optional(),
      weeklyTargets: z.array(z.any()).optional(),
      adaptationReason: z.string().optional(),
    }),
    outputSchema: z.object({
      action: z.string(),
    }),
    async execute(input, context) {
      if (input.action === 'get_active_plan') {
        const plan = await findActivePlan(context.userId, input.goalId || null);
        return {
          data: { action: input.action, plan },
          summary: plan ? `Loaded active plan "${plan.title}" (v${plan.version})` : 'No active plan found',
        };
      }

      if (input.action === 'save_plan') {
        const plan = await saveVersionedPlan({
          userId: context.userId,
          goalId: input.goalId || null,
          title: input.title || 'Personalized Action Plan',
          summary: input.summary || '',
          startDate: input.startDate,
          endDate: input.endDate,
          tasks: input.tasks || [],
          weeklyTargets: input.weeklyTargets || [],
          adaptationReason: input.adaptationReason || '',
        });
        return {
          data: { action: input.action, plan },
          summary: `Saved plan "${plan.title}" (v${plan.version})`,
        };
      }

      if (input.action === 'update_plan') {
        if (!input.planId) throw new Error('planId is required for update_plan');
        const updated = await updatePlanRow(context.userId, input.planId, {
          title: input.title,
          summary: input.summary,
          tasks: input.tasks,
          weeklyTargets: input.weeklyTargets,
          adaptationReason: input.adaptationReason,
        });
        if (!updated) throw new Error('Plan not found or access denied');
        return {
          data: { action: input.action, plan: updated },
          summary: `Updated plan "${updated.title}" to v${updated.version}`,
        };
      }

      throw new Error(`Unsupported planSaver action: ${input.action}`);
    },
  },
};

export async function executeToolWithRetry({
  toolName,
  input,
  context,
  maxRetries = 2,
  timeoutMs = 10000,
}) {
  const tool = toolRegistry[toolName];
  if (!tool) {
    return {
      ok: false,
      record: {
        toolName,
        inputSummary: JSON.stringify(input || {}).slice(0, 160),
        outputSummary: '',
        status: 'failed',
        retries: 0,
        durationMs: 0,
        error: `Unknown tool: ${toolName}`,
        timestamp: new Date(),
      },
      data: null,
    };
  }

  const parsedInput = tool.inputSchema.safeParse(input || {});
  if (!parsedInput.success) {
    return {
      ok: false,
      record: {
        toolName,
        inputSummary: JSON.stringify(input || {}).slice(0, 160),
        outputSummary: '',
        status: 'failed',
        retries: 0,
        durationMs: 0,
        error: `Invalid tool input: ${parsedInput.error.issues[0]?.message || 'schema mismatch'}`,
        timestamp: new Date(),
      },
      data: null,
    };
  }

  const inputSummary = summarizeToolInput(toolName, parsedInput.data);
  let lastError = null;
  let retries = 0;
  const overallStart = Date.now();

  while (retries <= maxRetries) {
    let timeoutId;
    try {
      const result = await Promise.race([
        tool.execute(parsedInput.data, context),
        new Promise((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error(`Tool ${toolName} timed out after ${timeoutMs}ms`)),
            timeoutMs
          );
        }),
      ]);

      return {
        ok: true,
        data: result.data,
        record: {
          toolName,
          inputSummary,
          outputSummary: result.summary || 'Completed',
          status: 'success',
          retries,
          durationMs: Date.now() - overallStart,
          error: '',
          timestamp: new Date(),
        },
      };
    } catch (err) {
      lastError = err;
      retries += 1;
      if (retries > maxRetries) break;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    ok: false,
    data: null,
    record: {
      toolName,
      inputSummary,
      outputSummary: '',
      status: 'failed',
      retries: retries - 1,
      durationMs: Date.now() - overallStart,
      error: lastError?.message || 'Tool execution failed',
      timestamp: new Date(),
    },
  };
}

function summarizeToolInput(toolName, data) {
  if (toolName === 'memorySearch') {
    return `query="${(data.query || '').slice(0, 50)}", limit=${data.limit}`;
  }
  if (toolName === 'memoryStore') {
    return `action=${data.action}${data.category ? `, [${data.category}]` : ''}`;
  }
  if (toolName === 'goalManager') {
    return `action=${data.action}${data.goal?.title ? `, title="${data.goal.title.slice(0, 40)}"` : ''}`;
  }
  if (toolName === 'calculator') {
    return data.operation === 'arithmetic'
      ? `expr="${data.expression || '0'}"`
      : `capacity(${data.dailyAvailableMinutes}m/d, ${data.durationDays}d)`;
  }
  if (toolName === 'calculateProgress') {
    return `window=${data.days}d`;
  }
  if (toolName === 'taskManager') {
    const extra = data.tasks ? `count=${data.tasks.length}` : data.task?.title || data.taskId || '';
    return `action=${data.action}${extra ? `, ${extra}` : ''}`;
  }
  if (toolName === 'reminderScheduler') {
    return `action=${data.action}${data.title ? `, title="${data.title}"` : ''}`;
  }
  if (toolName === 'planSaver') {
    return `action=${data.action}${data.title ? `, title="${data.title}"` : ''}`;
  }
  return JSON.stringify(data).slice(0, 120);
}

function evaluateSafeArithmetic(expr) {
  const sanitized = String(expr || '').replace(/\s+/g, '');
  if (!sanitized || !/^[0-9+\-*/().]+$/.test(sanitized)) {
    throw new Error('Expression contains unsupported characters');
  }
  let pos = 0;

  function parseExpression() {
    let val = parseTerm();
    while (pos < sanitized.length && (sanitized[pos] === '+' || sanitized[pos] === '-')) {
      const op = sanitized[pos++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm() {
    let val = parseFactor();
    while (pos < sanitized.length && (sanitized[pos] === '*' || sanitized[pos] === '/')) {
      const op = sanitized[pos++];
      const right = parseFactor();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      val = op === '*' ? val * right : val / right;
    }
    return val;
  }

  function parseFactor() {
    if (sanitized[pos] === '+' || sanitized[pos] === '-') {
      const sign = sanitized[pos++] === '-' ? -1 : 1;
      return sign * parseFactor();
    }
    if (sanitized[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (sanitized[pos++] !== ')') throw new Error('Mismatched parentheses');
      return inner;
    }
    const start = pos;
    while (pos < sanitized.length && /[0-9.]/.test(sanitized[pos])) pos++;
    if (start === pos) throw new Error('Invalid number syntax');
    const num = Number(sanitized.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid numeric value');
    return num;
  }

  const out = parseExpression();
  if (pos !== sanitized.length) throw new Error('Unexpected trailing characters');
  return Math.round(out * 10000) / 10000;
}
