import { Router } from 'express';
import {
  register,
  login,
  getMe,
  updateSettings,
  extractOnboarding,
  confirmOnboarding,
} from '../controllers/authController.js';
import { requireAuth, authRateLimiter } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  registerSchema,
  loginSchema,
  updateSettingsSchema,
  onboardingExtractSchema,
  onboardingConfirmSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', authRateLimiter, validateBody(registerSchema), register);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.get('/me', requireAuth, getMe);
router.patch('/settings', requireAuth, validateBody(updateSettingsSchema), updateSettings);
router.post('/onboarding/extract', requireAuth, validateBody(onboardingExtractSchema), extractOnboarding);
router.post('/onboarding/confirm', requireAuth, validateBody(onboardingConfirmSchema), confirmOnboarding);

export default router;
