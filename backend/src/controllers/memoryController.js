import { asyncHandler } from '../utils/errors.js';
import {
  listMemories,
  upsertMemory,
  updateMemoryById,
  deleteMemoryById,
  deleteAllMemories,
} from '../services/memoryService.js';

export const getMemories = asyncHandler(async (req, res) => {
  const { category, search, limit } = req.query;
  const memories = await listMemories({
    userId: req.user.id,
    category,
    search,
    limit,
  });

  res.status(200).json({
    success: true,
    data: {
      memories,
      count: memories.length,
    },
  });
});

export const createMemory = asyncHandler(async (req, res) => {
  const result = await upsertMemory({
    userId: req.user.id,
    ...req.validatedBody,
    verified: true,
  });

  res.status(result.action === 'created' ? 201 : 200).json({
    success: true,
    data: result,
  });
});

export const updateMemory = asyncHandler(async (req, res) => {
  const memory = await updateMemoryById({
    userId: req.user.id,
    memoryId: req.params.id,
    updates: req.validatedBody,
  });

  res.status(200).json({
    success: true,
    data: { memory },
  });
});

export const removeMemory = asyncHandler(async (req, res) => {
  const deleted = await deleteMemoryById({
    userId: req.user.id,
    memoryId: req.params.id,
  });

  res.status(200).json({
    success: true,
    data: { deletedId: deleted.id },
  });
});

export const clearAllMemories = asyncHandler(async (req, res) => {
  const confirmToken = req.body?.confirm || req.query?.confirm || '';
  const approvalId = req.body?.approvalId || req.query?.approvalId || '';

  const result = await deleteAllMemories({
    userId: req.user.id,
    approvalId,
    confirmToken,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});
