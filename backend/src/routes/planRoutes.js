import { Router } from 'express';
import { getPlans, getPlanById, generatePlan, adaptActivePlans } from '../controllers/planController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { generatePlanSchema } from '../validators/coreValidators.js';

const router = Router();
router.use(requireAuth);

router.get('/', getPlans);
router.post('/generate', validateBody(generatePlanSchema), generatePlan);
router.post('/adapt', adaptActivePlans);
router.get('/:id', getPlanById);

export default router;
