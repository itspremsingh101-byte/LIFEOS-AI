import { Router } from 'express';
import { triggerAutomation, triggerSelfCatchup } from '../controllers/opsController.js';
import { requireAutomationSecret, requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/run', requireAutomationSecret, triggerAutomation);
router.post('/self', requireAuth, triggerSelfCatchup);

export default router;
