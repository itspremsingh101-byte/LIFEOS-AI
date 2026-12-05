import { Router } from 'express';
import { getGoals, createGoal, updateGoal, deleteGoal } from '../controllers/goalController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createGoalSchema, updateGoalSchema } from '../validators/coreValidators.js';

const router = Router();
router.use(requireAuth);

router.get('/', getGoals);
router.post('/', validateBody(createGoalSchema), createGoal);
router.patch('/:id', validateBody(updateGoalSchema), updateGoal);
router.delete('/:id', deleteGoal);

export default router;
