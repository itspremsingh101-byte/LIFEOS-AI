import { z } from 'zod';
import { MEMORY_CATEGORIES } from '../repositories/memoryRepository.js';

export const createMemorySchema = z.object({
  category: z.enum(MEMORY_CATEGORIES),
  content: z.string().trim().min(2, 'Memory content is required').max(1000),
  importance: z.number().int().min(1).max(10).optional().default(6),
  confidence: z.number().min(0).max(1).optional().default(1),
  source: z.enum(['onboarding', 'user_chat', 'manual', 'agent_extracted', 'system']).optional().default('manual'),
});

export const updateMemorySchema = z.object({
  category: z.enum(MEMORY_CATEGORIES).optional(),
  content: z.string().trim().min(2).max(1000).optional(),
  importance: z.number().int().min(1).max(10).optional(),
  confidence: z.number().min(0).max(1).optional(),
  verified: z.boolean().optional(),
});
