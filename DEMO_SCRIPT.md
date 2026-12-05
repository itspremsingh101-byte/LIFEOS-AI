# LIFEOS AI — Hackathon Live Demo & Video Script

**Target Duration:** 3.5 to 4.5 minutes  
**Demo Account (Optional Seeder):** `demo@lifeos.ai` / `DemoUser!2026` (via `npm.cmd --prefix backend run seed:demo`) or fresh registration.

---

## Pre-Demo Checklist
- Backend running on `http://localhost:5000` (or deployed Render URL) with Supabase PostgreSQL & `GEMINI_API_KEY` configured.
- Frontend running on `http://localhost:5173` (or deployed Vercel URL).
- Seeded demo account loaded (contains starter memories, active DSA goal, 2 completed tasks, and 3 `[TEST DATA]` missed tasks) OR register a fresh user live.

---

## Step-by-Step Live Walkthrough & Script

### 0:00 – 0:30 | Hook & Landing Page (`/`)
- **Action:** Show Landing Page (`http://localhost:5173/`). Toggle the interactive preview tabs (`Execution Trace`, `Long-Term Memory`, `Adaptive Engine`).
- **Narration:** *"Most AI assistants forget who you are the moment you close the tab. LIFEOS AI is an autonomous, memory-driven personal operating system that remembers your skills and constraints, builds realistic plans, executes real database tools, tracks deterministic progress, and adapts when life gets busy."*

### 0:30 – 1:10 | Registration / Sign-In & Conversational Onboarding (`/auth`, `/onboarding`)
- **Action:** Either sign in with `demo@lifeos.ai` or register a new account -> enter narrative on Onboarding Step 1 -> show extracted profile on Step 2 -> confirm and launch Dashboard.
- **Narration:** *"During onboarding, users describe themselves naturally. LIFEOS extracts structured facts—available minutes, study hours, skills, and limitations—and lets the user inspect and confirm everything before saving to PostgreSQL."*

### 1:10 – 2:00 | Multi-Agent Goal Planning & Live Execution Trace (`/agent`, `/activity`)
- **Action:** Navigate to **AI Agent** (`/agent`). Submit:
  > *"I want to become a full-stack developer in 90 days while maintaining my college studies."*
- **Show on screen:**
  - The orchestrator response with milestones and scheduled tasks.
  - The **Execution Trace** side panel showing real tool calls: `memorySearch()`, `calculateProgress()`, `planSaver()`, `taskManager()`, and `reminderScheduler()` with actual durations.
- **Action:** Click **Full Execution Center** (`/activity`) and click **Replay via SSE** to show the persisted run replaying over Server-Sent Events.
- **Narration:** *"Behind the scenes, our Central Orchestrator coordinates five specialized agents. The Memory Agent retrieves my college schedule constraint, the Planning Agent builds a roadmap within my daily time budget, and the Execution Agent invokes real PostgreSQL-backed tools—never fabricated logs."*

### 2:00 – 2:45 | Daily Planner, Task Completion & Deterministic Analytics (`/planner`, `/progress`)
- **Action:** Open **Daily Planner** (`/planner`), check off a scheduled task to mark it complete, and schedule a reminder.
- **Action:** Open **Progress** (`/progress`) and show the completion rate, consistency streak, missed/overdue counter, and Recharts visualizations.
- **Narration:** *"Every metric here is computed deterministically in JavaScript directly from PostgreSQL task records—zero hallucinated numbers."*

### 2:45 – 3:25 | Missed Tasks & Autonomous Adaptation (`/dashboard` or `/planner` -> `Adapt Missed Tasks`)
- **Action:** Filter **Daily Planner** by `overdue` or `missed` (shows the 3 `[TEST DATA]` missed tasks) and click **Adapt Missed Tasks** (or run *"I missed 3 consecutive study sessions. Please adapt my daily schedule."* in **AI Agent**).
- **Show on screen:** The Adaptation Agent's diagnosis, reduced daily session durations, and the overdue tasks redistributed across upcoming days (`Rescheduled` badges).
- **Narration:** *"When sessions are missed, LIFEOS doesn't nag or keep an impossible schedule. The Adaptation Agent diagnoses overload, trims session duration, redistributes missed tasks across upcoming days, and versions the active plan."*

### 3:25 – 4:10 | Memory Control, Hard Deletion & Human Approval Gate (`/memory`, `/notifications`)
- **Action:** Open **My Memory** (`/memory`). Edit a preference memory, then delete a memory with the trash icon to prove permanent hard deletion from PostgreSQL retrieval.
- **Action:** In **AI Agent** (`/agent`), submit: *"Please delete all memories from my account."*
- **Show on screen:** Execution pauses with `awaiting_approval` status. Open **Notifications & Approvals** (`/notifications`) and click **Reject** (or **Approve**).
- **Narration:** *"Users own their memory completely—edits override AI extractions and deletions are permanent. And for any irreversible action, LIFEOS enforces a human-in-the-loop approval gate before executing."*

### 4:10 – 4:30 | Closing (`/settings`)
- **Action:** Briefly show **Settings & Privacy** (`/settings`) highlighting timezone awareness, autonomous checks (`node-cron` + GitHub Actions), and JWT user isolation.
- **Narration:** *"LIFEOS AI closes the loop between memory, planning, execution, observation, and evolution. Thank you."*
