import { Router } from 'express';
import { getProgress, getWeeklyProgress } from '../controllers/progressController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', getProgress);
router.get('/weekly', getWeeklyProgress);

export default router;
