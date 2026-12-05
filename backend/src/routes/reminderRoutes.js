import { Router } from 'express';
import { getReminders, createReminder, updateReminder } from '../controllers/opsController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createReminderSchema, updateReminderSchema } from '../validators/coreValidators.js';

const router = Router();
router.use(requireAuth);

router.get('/', getReminders);
router.post('/', validateBody(createReminderSchema), createReminder);
router.patch('/:id', validateBody(updateReminderSchema), updateReminder);

export default router;
