# LIFEOS AI
### *"Your Goals. Your AI. Your Evolution."*

An autonomous, memory-driven personal operating system that remembers your identity, converts goals into realistic plans, executes real backend tools, computes deterministic progress metrics, detects missed activities, and automatically adapts upcoming schedules.

---

## Problem Statement

Generic AI assistants are stateless and forgetful. Users repeatedly re-explain their goals, skills, daily schedules, and past setbacks, receiving generic advice disconnected from real execution or progress tracking.

## Solution

**LIFEOS AI** closes the loop between **memory, planning, execution, observation, and adaptation**:
1. **Remembers** structured user facts across 8 categorized memory types in Supabase PostgreSQL, with full user inspection, editing, and hard deletion.
2. **Plans** realistic milestones, weekly targets, and daily tasks bounded by the user's real available minutes and constraints.
3. **Executes** real PostgreSQL-backed tools (`memorySearch`, `memoryStore`, `goalManager`, `calculator`, `calculateProgress`, `taskManager`, `reminderScheduler`, `planSaver`) through a Central Orchestrator with visible step-by-step traces and SSE streaming.
4. **Tracks** completion rates, streaks, overdue tasks, and week-over-week trends in deterministic JavaScript.
5. **Adapts** workloads automatically when sessions are missed or completion drops, preserving deadlines while redistributing tasks.
6. **Automates** daily/weekly checks via `node-cron`, GitHub Actions scheduled workflows, and on-login catch-up jobs.

---

## System Architecture

```mermaid
flowchart TB
    UI["React + Vite + Tailwind Frontend"] -->|JWT REST + SSE| API["Express.js API Gateway"]
    GH["GitHub Actions Cron"] -->|x-automation-secret| AUTO["Automation Endpoint /api/automation/run"]
    CRON["node-cron Hourly Scheduler"] --> AUTO

    API --> AUTH["JWT + bcrypt + Zod Middleware"]
    AUTH --> ORCH["Central Orchestrator (orchestrator.js)"]

    ORCH --> MEMA["Memory Agent"]
    ORCH --> PLANA["Planning Agent"]
    ORCH --> EXECA["Execution Agent"]
    ORCH --> PROGA["Progress Agent"]
    ORCH --> ADAPTA["Adaptation Agent"]

    PLANA -->|Structured JSON| GEM["Google Gemini Flash API"]
    MEMA -->|Fact Extraction| GEM
    ADAPTA -->|Optional Reasoning| GEM

    ORCH --> REG["Real Tool Registry (8 Tools)"]
    REG --> T1["memorySearch() / memoryStore()"]
    REG --> T2["goalManager() / calculator()"]
    REG --> T3["calculateProgress()"]
    REG --> T4["taskManager()"]
    REG --> T5["reminderScheduler() / planSaver()"]

    T1 & T2 & T3 & T4 & T5 --> DB[("Supabase PostgreSQL (RLS + RPCs)")]
    EXECA -->|Irreversible / Risky| APP["Human Approval Queue"]
```

---

## Multi-Agent Modules

| Agent | File | Responsibilities |
| :--- | :--- | :--- |
| **Memory Agent** | `backend/src/agents/memoryAgent.js` | Extracts durable facts, prevents duplicates, scores relevance by keyword/importance/recency, respects manual edits & hard deletes. |
| **Planning Agent** | `backend/src/agents/planningAgent.js` | Converts natural-language goals into structured milestones, weekly targets, and daily tasks bounded by daily available minutes. |
| **Execution Agent** | `backend/src/agents/executionAgent.js` | Persists plans, batch-creates tasks, schedules reminders/notifications, and gates sensitive actions behind human approvals. |
| **Progress Agent** | `backend/src/agents/progressAgent.js` | Computes real completion rates, streaks, overdue tasks, and weekly deltas deterministically in JavaScript. |
| **Adaptation Agent** | `backend/src/agents/adaptationAgent.js` | Detects missed/overdue patterns, reduces overloaded daily durations, redistributes overdue tasks across upcoming days, and versions plans. |

---

## Real Tool Registry (`backend/src/tools/toolRegistry.js`)

1. **`memorySearch`**: Queries PostgreSQL `memories` rows scoped to `user_id` using weighted keyword overlap, importance, confidence, and recency.
2. **`memoryStore`**: Persists, updates, or deletes user-owned `memories` rows safely while preserving manual edit precedence.
3. **`goalManager`**: Lists, creates, or updates user-owned `goals` and normalized `milestones`.
4. **`calculator`**: Computes deterministic daily/weekly schedule bandwidth feasibility and safe arithmetic math.
5. **`calculateProgress`**: Aggregates PostgreSQL `tasks` and `goals` rows deterministically for streaks, completion percentages, overdue counts, and daily chart series.
6. **`taskManager`**: Performs real `create`, `create_batch`, `get`, `update`, and `complete` operations on `tasks` rows.
7. **`reminderScheduler`**: Creates deduplicated `reminders` and `notifications` rows and retrieves due reminders.
8. **`planSaver`**: Persists versioned `plans` roadmaps atomically via `save_versioned_plan` PostgreSQL RPC and supersedes prior versions cleanly.

---

## Database Schema (Supabase PostgreSQL + RLS)

Defined across three SQL migrations in `supabase/migrations/` (`001_initial_schema.sql`, `002_rls_policies.sql`, `003_transactions_rpc.sql`):

- **`users`**: `id` (UUID PK), `name`, `email`, `password_hash`, `timezone`, `onboarding_completed`, `automation_state`
- **`user_profiles`**: `user_id` (FK -> `users`), `preferred_name`, `profession_or_education`, `daily_available_minutes`, `study_or_work_hours`, `learning_style`, `interests`, `existing_habits`, `limitations`
- **`user_preferences`**: `user_id` (FK -> `users`), `notifications`, `daily_reminder_hour`, `adaptive_rescheduling`
- **`memories`**: `user_id`, `category` (`Profile`, `Goals`, `Preferences`, `Habits`, `Skills`, `Limitations`, `Achievements`, `Progress`), `content`, `keywords`, `source`, `confidence`, `importance`, `verified`
- **`goals` & `milestones`**: `user_id`, `title`, `description`, `category`, `deadline`, `priority`, `status`, `weekly_target_minutes`, plus normalized `milestones` rows (`goal_id`, `title`, `target_date`, `completed`)
- **`plans`**: `user_id`, `goal_id`, `title`, `summary`, `start_date`, `end_date`, `tasks`, `weekly_targets`, `adaptation_reason`, `status`, `version`
- **`tasks`**: `user_id`, `goal_id`, `plan_id`, `title`, `description`, `duration`, `priority`, `due_date`, `status`, `completed_at`, `reschedule_count`, `source`
- **`progress_snapshots`**: `user_id`, `goal_id`, `date`, `completed_tasks`, `total_tasks`, `missed_tasks`, `completion_rate`, `streak`
- **`agent_runs` & `agent_events`**: `user_id`, `request`, `intent`, `status`, `planning_summary`, `agents_selected`, `steps`, `tools_used`, `result`, `error`, `used_fallback`, plus streamed timeline `agent_events`
- **`reminders`**: `user_id`, `task_id`, `title`, `message`, `scheduled_at`, `timezone`, `status`, `dedupe_key`
- **`notifications`**: `user_id`, `title`, `message`, `type`, `read`, `dedupe_key`
- **`approvals`**: `user_id`, `agent_run_id`, `action`, `description`, `payload`, `status`, `expires_at`, `resolved_at`

---

## Local Development Setup

### 1. Prerequisites
- Node.js 20+
- Supabase project (PostgreSQL database + Service Role Key, kept strictly server-side)
- Google AI Studio `GEMINI_API_KEY` (optional: deterministic fallback keeps the app operational without an API key)

### 2. Database Migrations & Environment Configuration
1. Run `supabase/setup_all.sql` in the Supabase **SQL Editor**. It combines migrations 001 -> 002 -> 003 in order and ends with table, RLS, and RPC permission verification queries. Alternatively, run the three files in `supabase/migrations/` individually in that order.
2. Copy `backend/.env.example` (or root `.env.example`) to `backend/.env` and configure:
```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
JWT_SECRET=your_strong_64_char_secret
JWT_EXPIRES_IN=7d
AUTOMATION_SECRET=your_strong_automation_secret
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
CLIENT_URL=http://localhost:5173
PORT=5000
NODE_ENV=development
```

### 3. Install & Run
```bash
# Install dependencies
npm --prefix backend install
npm --prefix frontend install

# Run backend PostgreSQL + RLS integration tests (uses @electric-sql/pglite in test mode)
npm --prefix backend test

# Seed hackathon demo account (development only, requires configured Supabase)
npm --prefix backend run seed:demo

# Start backend (port 5000) & frontend (port 5173)
npm run dev:backend
npm run dev:frontend
```

---

## REST API Reference

| Group | Endpoints |
| :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/settings`, `POST /api/auth/onboarding/extract`, `POST /api/auth/onboarding/confirm` |
| **Memory** | `GET /api/memories`, `POST /api/memories`, `PATCH /api/memories/:id`, `DELETE /api/memories/:id`, `DELETE /api/memories` |
| **Goals** | `GET /api/goals`, `POST /api/goals`, `PATCH /api/goals/:id`, `DELETE /api/goals/:id` |
| **Plans** | `GET /api/plans`, `POST /api/plans/generate`, `POST /api/plans/adapt`, `GET /api/plans/:id` |
| **Tasks** | `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` |
| **Progress** | `GET /api/progress`, `GET /api/progress/weekly` |
| **Agent** | `POST /api/agent/run`, `GET /api/agent/runs`, `GET /api/agent/runs/:id`, `GET /api/agent/runs/:id/stream` |
| **Reminders** | `GET /api/reminders`, `POST /api/reminders`, `PATCH /api/reminders/:id` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` |
| **Approvals** | `GET /api/approvals`, `POST /api/approvals/:id/approve`, `POST /api/approvals/:id/reject` |
| **Automation** | `POST /api/automation/run` (`x-automation-secret`), `POST /api/automation/self` |

---

## Deployment Guide

1. **Supabase PostgreSQL**: Create a Supabase project, run `supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql`, and `003_transactions_rpc.sql`, and copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. **Backend (Render)**: Connect the repository using `render.yaml` (`rootDir: backend`, `startCommand: npm start`). Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `JWT_SECRET`, `AUTOMATION_SECRET`, and `CLIENT_URL` (your Vercel URL).
3. **Frontend (Vercel)**: Deploy `frontend/` (`npm run build`, output `dist`, SPA rewrites in `frontend/vercel.json`) with `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
4. **GitHub Actions Cron**: Add `BACKEND_AUTOMATION_URL` (`https://<your-render-service>.onrender.com/api/automation/run`) and `AUTOMATION_SECRET` to repository secrets for `.github/workflows/automation.yml`.

---

## Hackathon Demo Scenario

1. Seed demo data (`npm --prefix backend run seed:demo`) or register a new user and complete onboarding.
2. Sign in (demo credentials: `demo@lifeos.ai` / `DemoUser!2026` — preloaded with `[TEST DATA]` completed and missed tasks).
3. In **AI Agent**, submit: *"I want to become a full-stack developer in 90 days while maintaining my college studies."*
4. Inspect **Agent Activity** to view real tool calls (`memorySearch`, `calculateProgress`, `planSaver`, `taskManager`, `reminderScheduler`) and live SSE replay.
5. Complete a task in **Daily Planner**, observe real metrics in **Progress**, and trigger **Adapt Missed Tasks** (or ask the Agent to adapt) to watch the **Adaptation Agent** rebalance the `[TEST DATA]` missed tasks.
6. Visit **My Memory** to edit a stored preference and delete a memory, verifying hard deletion across retrieval.
