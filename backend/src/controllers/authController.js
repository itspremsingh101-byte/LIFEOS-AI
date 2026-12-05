import bcrypt from 'bcryptjs';
import {
  findUserByEmail,
  createUserWithDefaults,
  updateUserAndProfile,
} from '../repositories/userRepository.js';
import { createGoalWithMilestones } from '../repositories/goalRepository.js';
import { signAuthToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { validateRuntimeEnv } from '../config/env.js';
import { extractOnboardingProfile } from '../services/onboardingService.js';
import { upsertMemory } from '../services/memoryService.js';
import { runLoginCatchup } from '../jobs/automationService.js';

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, timezone } = req.validatedBody;

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUserWithDefaults({
    name,
    email,
    passwordHash,
    timezone: timezone || 'UTC',
    profile: {
      preferredName: name,
    },
  });

  const token = signAuthToken(user.id);

  res.status(201).json({
    success: true,
    data: {
      user,
      token,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  const userWithHash = await findUserByEmail(email, { includePasswordHash: true });
  if (!userWithHash) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, userWithHash.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const { passwordHash: _removed, ...safeUser } = userWithHash;
  const token = signAuthToken(safeUser.id);

  let catchup = null;
  try {
    catchup = await runLoginCatchup(safeUser);
  } catch {
    catchup = null;
  }

  res.status(200).json({
    success: true,
    data: {
      user: safeUser,
      token,
      catchup,
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const runtime = validateRuntimeEnv();
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
      aiConfigured: runtime.aiConfigured,
    },
  });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const updates = req.validatedBody;
  const updatedUser = await updateUserAndProfile({
    userId: req.user.id,
    name: updates.name,
    timezone: updates.timezone,
    profile: updates.profile,
    preferences: updates.preferences,
  });

  res.status(200).json({
    success: true,
    data: {
      user: updatedUser,
    },
  });
});

export const extractOnboarding = asyncHandler(async (req, res) => {
  const { narrative, timezone } = req.validatedBody;
  const extracted = await extractOnboardingProfile({
    narrative,
    fallbackName: req.user.name,
    timezone: timezone || req.user.timezone || 'UTC',
  });

  res.status(200).json({
    success: true,
    data: extracted,
  });
});

export const confirmOnboarding = asyncHandler(async (req, res) => {
  const data = req.validatedBody;
  const userId = req.user.id;

  const updatedUser = await updateUserAndProfile({
    userId,
    timezone: data.timezone || req.user.timezone,
    onboardingCompleted: true,
    profile: {
      preferredName: data.preferredName,
      professionOrEducation: data.professionOrEducation,
      dailyAvailableMinutes: data.dailyAvailableMinutes,
      studyOrWorkHours: data.studyOrWorkHours,
      learningStyle: data.learningStyle,
      interests: data.interests,
      existingHabits: data.existingHabits,
      limitations: data.limitations,
    },
    preferences: data.notificationPreferences
      ? { notifications: data.notificationPreferences }
      : undefined,
  });

  const memoryOps = [];
  if (data.professionOrEducation) {
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Profile',
        content: `Background: ${data.professionOrEducation}. Preferred name: ${data.preferredName}.`,
        source: 'onboarding',
        confidence: 1,
        importance: 8,
        verified: true,
      })
    );
  }
  if (data.learningStyle || data.studyOrWorkHours) {
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Preferences',
        content: `Daily time budget: ${data.dailyAvailableMinutes} mins. Study/work hours: ${data.studyOrWorkHours || 'Flexible'}. Learning style: ${data.learningStyle || 'Balanced'}.`,
        source: 'onboarding',
        confidence: 1,
        importance: 8,
        verified: true,
      })
    );
  }
  for (const skill of data.skills) {
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Skills',
        content: `Current skill: ${skill}`,
        source: 'onboarding',
        confidence: 0.95,
        importance: 7,
        verified: true,
      })
    );
  }
  for (const habit of data.existingHabits) {
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Habits',
        content: `Existing habit: ${habit}`,
        source: 'onboarding',
        confidence: 0.95,
        importance: 6,
        verified: true,
      })
    );
  }
  for (const limitation of data.limitations) {
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Limitations',
        content: `Constraint/limitation: ${limitation}`,
        source: 'onboarding',
        confidence: 1,
        importance: 9,
        verified: true,
      })
    );
  }

  const createdGoals = [];
  for (const title of data.primaryGoals) {
    const goal = await createGoalWithMilestones({
      userId,
      title,
      description: 'Added during personalized onboarding',
      category: 'career',
      priority: 'high',
      status: 'active',
      weeklyTargetMinutes: Math.max(90, Math.round(data.dailyAvailableMinutes * 5)),
    });
    createdGoals.push(goal);
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Goals',
        content: `Primary goal: ${title}`,
        source: 'onboarding',
        confidence: 1,
        importance: 9,
        verified: true,
      })
    );
  }
  for (const title of data.secondaryGoals) {
    const goal = await createGoalWithMilestones({
      userId,
      title,
      description: 'Secondary goal added during onboarding',
      category: 'personal',
      priority: 'medium',
      status: 'active',
      weeklyTargetMinutes: Math.max(60, Math.round(data.dailyAvailableMinutes * 2)),
    });
    createdGoals.push(goal);
    memoryOps.push(
      upsertMemory({
        userId,
        category: 'Goals',
        content: `Secondary goal: ${title}`,
        source: 'onboarding',
        confidence: 1,
        importance: 7,
        verified: true,
      })
    );
  }

  await Promise.all(memoryOps);

  res.status(200).json({
    success: true,
    data: {
      user: updatedUser,
      goalsCreated: createdGoals.length,
    },
  });
});
