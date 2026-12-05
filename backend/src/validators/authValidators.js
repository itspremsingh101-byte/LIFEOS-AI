import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password too long'),
  timezone: z.string().trim().min(1).max(64).optional().default('UTC'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  profile: z
    .object({
      preferredName: z.string().trim().max(80).optional(),
      professionOrEducation: z.string().trim().max(160).optional(),
      dailyAvailableMinutes: z.number().int().min(15).max(720).optional(),
      studyOrWorkHours: z.string().trim().max(120).optional(),
      learningStyle: z.string().trim().max(120).optional(),
      interests: z.array(z.string().trim().max(60)).max(20).optional(),
      existingHabits: z.array(z.string().trim().max(100)).max(20).optional(),
      limitations: z.array(z.string().trim().max(160)).max(20).optional(),
    })
    .optional(),
  preferences: z
    .object({
      notifications: z
        .object({
          inApp: z.boolean().optional(),
          browser: z.boolean().optional(),
          dailyPlan: z.boolean().optional(),
          reminders: z.boolean().optional(),
          missedTaskAlerts: z.boolean().optional(),
          weeklyReport: z.boolean().optional(),
        })
        .optional(),
      dailyReminderHour: z.number().int().min(0).max(23).optional(),
      adaptiveRescheduling: z.boolean().optional(),
    })
    .optional(),
});

export const onboardingExtractSchema = z.object({
  narrative: z.string().trim().min(10, 'Please tell us a bit about yourself and your goals').max(4000),
  timezone: z.string().trim().max(64).optional(),
});

export const onboardingConfirmSchema = z.object({
  preferredName: z.string().trim().min(1).max(80),
  professionOrEducation: z.string().trim().max(160).default(''),
  primaryGoals: z.array(z.string().trim().min(2).max(200)).max(10).default([]),
  secondaryGoals: z.array(z.string().trim().min(2).max(200)).max(10).default([]),
  interests: z.array(z.string().trim().max(60)).max(20).default([]),
  skills: z.array(z.string().trim().max(100)).max(20).default([]),
  dailyAvailableMinutes: z.number().int().min(15).max(720).default(90),
  studyOrWorkHours: z.string().trim().max(120).default(''),
  learningStyle: z.string().trim().max(120).default(''),
  existingHabits: z.array(z.string().trim().max(120)).max(20).default([]),
  limitations: z.array(z.string().trim().max(160)).max(20).default([]),
  timezone: z.string().trim().max(64).default('UTC'),
  notificationPreferences: z
    .object({
      inApp: z.boolean().default(true),
      browser: z.boolean().default(false),
      dailyPlan: z.boolean().default(true),
      reminders: z.boolean().default(true),
    })
    .optional(),
});
