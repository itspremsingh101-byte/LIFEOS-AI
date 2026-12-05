import { Router } from 'express';
import {
  executeAgentRun,
  getAgentRuns,
  getAgentRunById,
  streamAgentRun,
} from '../controllers/agentController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { agentRunSchema } from '../validators/coreValidators.js';

const router = Router();
router.use(requireAuth);

router.post('/run', validateBody(agentRunSchema), executeAgentRun);
router.get('/runs', getAgentRuns);
router.get('/runs/:id', getAgentRunById);
router.get('/runs/:id/stream', streamAgentRun);

export default router;
