/**
 * Development-only Hackathon Demo Seed Script (Supabase PostgreSQL).
 * Creates an explicit demo account with realistic starter memories, goals,
 * completed tasks, and simulated missed tasks to demonstrate Progress + Adaptation.
 */
import bcrypt from 'bcryptjs';
import { getSupabaseAdmin } from '../config/supabase.js';
import { env } from '../config/env.js';
import { findUserByEmail, createUserWithDefaults } from '../repositories/userRepository.js';
import { createGoalWithMilestones } from '../repositories/goalRepository.js';
import { createTasksBatch } from '../repositories/taskRepository.js';
import { createNotificationRow } from '../repositories/opsRepository.js';
import { extractKeywords } from '../services/memoryService.js';
import { recordDailyProgressSnapshot } from '../services/progressService.js';

const DEMO_EMAIL = 'demo@lifeos.ai';
const DEMO_PASSWORD = 'DemoUser!2026';

async function seedDemo() {
  if (env.nodeEnv === 'production') {
    console.error('Refusing to run demo seed script in production.');
    process.exit(1);
  }

  const supabase = getSupabaseAdmin();
  let user = await findUserByEmail(DEMO_EMAIL);

  if (user) {
    await Promise.all([
      supabase.from('memories').delete().eq('user_id', user.id),
      supabase.from('goals').delete().eq('user_id', user.id),
      supabase.from('tasks').delete().eq('user_id', user.id),
      supabase.from('plans').delete().eq('user_id', user.id),
      supabase.from('notifications').delete().eq('user_id', user.id),
    ]);
  } else {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    user = await createUserWithDefaults({
      name: 'Aarav Demo',
      email: DEMO_EMAIL,
      passwordHash,
      timezone: 'Asia/Kolkata',
      onboardingCompleted: true,
      profile: {
        preferredName: 'Aarav',
        professionOrEducation: 'Computer Science Undergraduate',
        dailyAvailableMinutes: 90,
        studyOrWorkHours: '19:00 - 21:30',
        learningStyle: 'Project-based + hands-on coding',
        interests: ['Full-Stack Web', 'System Design', 'DSA'],
        existingHabits: ['Evening 30-min coding block'],
        limitations: ['College classes 9 AM - 4 PM on weekdays'],
      },
    });
  }

  const starterMemories = [
    { category: 'Profile', content: 'Computer Science undergraduate balancing college lectures and project building.', importance: 9 },
    { category: 'Skills', content: 'Strong foundation in HTML, CSS, JavaScript ES6, and basic React.', importance: 8 },
    { category: 'Preferences', content: 'Prefers 45-minute focused study sprints in the evening after college.', importance: 8 },
    { category: 'Limitations', content: 'Weekday college classes from 9 AM to 4 PM limit daytime study hours.', importance: 9 },
    { category: 'Habits', content: 'Consistent when tasks have clear deliverables and reminders.', importance: 7 },
  ];

  await supabase.from('memories').insert(
    starterMemories.map((m) => ({
      user_id: user.id,
      category: m.category,
      content: m.content,
      keywords: extractKeywords(m.content),
      source: 'onboarding',
      confidence: 1,
      importance: m.importance,
      verified: true,
    }))
  );

  const dsaGoal = await createGoalWithMilestones({
    userId: user.id,
    title: 'Master Core DSA Patterns for Internships',
    description: '[TEST DATA] Starter goal to demonstrate progress tracking and adaptive rescheduling.',
    category: 'study',
    priority: 'high',
    status: 'active',
    deadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
    weeklyTargetMinutes: 360,
    milestones: [
      { title: 'Arrays, Hashing & Two Pointers', completed: true, completedAt: new Date() },
      { title: 'Trees, Graphs & Recursion', completed: false },
    ],
  });

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  await createTasksBatch(user.id, [
    {
      goalId: dsaGoal.id,
      title: '[TEST DATA] Two Pointers & Sliding Window Drills (4 problems)',
      duration: 45,
      priority: 'high',
      dueDate: new Date(now - 5 * dayMs),
      status: 'completed',
      completedAt: new Date(now - 5 * dayMs),
      source: 'agent',
    },
    {
      goalId: dsaGoal.id,
      title: '[TEST DATA] HashMap & Frequency Counter Practice',
      duration: 45,
      priority: 'medium',
      dueDate: new Date(now - 4 * dayMs),
      status: 'completed',
      completedAt: new Date(now - 4 * dayMs),
      source: 'agent',
    },
    {
      goalId: dsaGoal.id,
      title: '[TEST DATA] Binary Search on Answer Pattern',
      duration: 60,
      priority: 'high',
      dueDate: new Date(now - 3 * dayMs),
      status: 'missed',
      source: 'agent',
    },
    {
      goalId: dsaGoal.id,
      title: '[TEST DATA] Stack & Monotonic Queue Implementation',
      duration: 60,
      priority: 'high',
      dueDate: new Date(now - 2 * dayMs),
      status: 'missed',
      source: 'agent',
    },
    {
      goalId: dsaGoal.id,
      title: '[TEST DATA] Linked List Cycle & Reversal Problems',
      duration: 50,
      priority: 'medium',
      dueDate: new Date(now - 1 * dayMs),
      status: 'missed',
      source: 'agent',
    },
    {
      goalId: dsaGoal.id,
      title: 'Today: Review Tree Traversals (BFS & DFS)',
      duration: 45,
      priority: 'high',
      dueDate: new Date(now),
      status: 'pending',
      source: 'agent',
    },
  ]);

  await createNotificationRow({
    userId: user.id,
    title: 'Demo Environment Seeded',
    message: 'Test data loaded: 2 completed tasks and 3 simulated missed sessions ready for live Adaptation Agent demo.',
    type: 'system',
  });

  await recordDailyProgressSnapshot({ userId: user.id, timezone: user.timezone });

  console.log('==============================================');
  console.log('[LIFEOS AI] Demo account seeded successfully!');
  console.log(`Email:    ${DEMO_EMAIL}`);
  console.log(`Password: ${DEMO_PASSWORD}`);
  console.log('==============================================');
}

seedDemo().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
