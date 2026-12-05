import { Router } from 'express';
import {
  getMemories,
  createMemory,
  updateMemory,
  removeMemory,
  clearAllMemories,
} from '../controllers/memoryController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createMemorySchema, updateMemorySchema } from '../validators/memoryValidators.js';

const router = Router();

router.use(requireAuth);

router.get('/', getMemories);
router.post('/', validateBody(createMemorySchema), createMemory);
router.patch('/:id', validateBody(updateMemorySchema), updateMemory);
router.delete('/:id', removeMemory);
router.delete('/', clearAllMemories);

export default router;
