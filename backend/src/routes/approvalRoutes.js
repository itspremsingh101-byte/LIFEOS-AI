import { Router } from 'express';
import { getApprovals, approveAction, rejectAction } from '../controllers/opsController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', getApprovals);
router.post('/:id/approve', approveAction);
router.post('/:id/reject', rejectAction);

export default router;
