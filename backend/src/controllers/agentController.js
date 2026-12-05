import {
  listAgentRunsByUser,
  findAgentRunById,
} from '../repositories/agentRunRepository.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { runOrchestrator, agentEvents } from '../agents/orchestrator.js';

export const executeAgentRun = asyncHandler(async (req, res) => {
  const { request, goalId } = req.validatedBody;
  const { agentRun, deduplicated } = await runOrchestrator({
    user: req.user,
    request,
    goalId: goalId || null,
  });

  res.status(deduplicated ? 200 : 201).json({
    success: true,
    data: {
      agentRun,
      deduplicated: Boolean(deduplicated),
    },
  });
});

export const getAgentRuns = asyncHandler(async (req, res) => {
  const runs = await listAgentRunsByUser(req.user.id, 40);
  res.status(200).json({
    success: true,
    data: { runs },
  });
});

export const getAgentRunById = asyncHandler(async (req, res) => {
  const run = await findAgentRunById(req.user.id, req.params.id);
  if (!run) {
    throw new AppError('Agent run not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    data: { run },
  });
});

export const streamAgentRun = asyncHandler(async (req, res) => {
  const run = await findAgentRunById(req.user.id, req.params.id);
  if (!run) {
    throw new AppError('Agent run not found', 404, 'NOT_FOUND');
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendSse = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  sendSse('snapshot', {
    runId: String(run.id),
    status: run.status,
    request: run.request,
    planningSummary: run.planningSummary,
    agentsSelected: run.agentsSelected,
  });

  for (const step of run.steps || []) {
    sendSse('step', step);
  }
  for (const tool of run.toolsUsed || []) {
    sendSse('tool', tool);
  }

  if (run.status !== 'running') {
    sendSse('complete', { agentRun: run });
    res.end();
    return;
  }

  const listener = (payload) => {
    sendSse(payload.event, payload.data);
    if (payload.event === 'complete' || payload.event === 'error') {
      agentEvents.off(String(run.id), listener);
      res.end();
    }
  };

  agentEvents.on(String(run.id), listener);

  req.on('close', () => {
    agentEvents.off(String(run.id), listener);
  });
});
