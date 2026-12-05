# LIFEOS AI — System Architecture

> *"Your Goals. Your AI. Your Evolution."*

LIFEOS AI is a closed-loop, memory-driven personal operating system built with a React + Vite + Tailwind CSS frontend, an Express + `@supabase/supabase-js` + Supabase PostgreSQL backend, five specialized backend agents coordinated by a Central Orchestrator, a deterministic JavaScript analytics engine, and Google Gemini Flash integration with deterministic fallback resilience.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    User["User Browser (React + Vite + Tailwind)"] -->|JWT REST + SSE| Gateway["Express API Gateway (backend/src/app.js)"]
    GHA["GitHub Actions Cron (.github/workflows/automation.yml)"] -->|x-automation-secret| AutoRoute["POST /api/automation/run"]
    Cron["node-cron Hourly Scheduler (automationService.js)"] --> AutoEngine["Automation Engine"]
    AutoRoute --> AutoEngine

    Gateway --> Security["Helmet + CORS + Rate Limiter + JWT + Zod"]
    Security --> Controllers["REST Controllers (auth, memory, goal, plan, task, progress, agent, ops)"]

    Controllers --> Orch["Central Orchestrator (orchestrator.js)"]
    Orch --> MemAgent["Memory Agent (memoryAgent.js)"]
    Orch --> PlanAgent["Planning Agent (planningAgent.js)"]
    Orch --> ExecAgent["Execution Agent (executionAgent.js)"]
    Orch --> ProgAgent["Progress Agent (progressAgent.js)"]
    Orch --> AdaptAgent["Adaptation Agent (adaptationAgent.js)"]

    MemAgent -->|Structured JSON| Gemini["Google Gemini REST API (geminiService.js)"]
    PlanAgent -->|Structured JSON| Gemini
    AdaptAgent -->|Optional Reasoning| Gemini
    Orch -->|Coaching JSON| Gemini

    Orch --> Tools["Real Backend Tool Registry (toolRegistry.js)"]
    Tools --> T1["memorySearch() / memoryStore()"]
    Tools --> T2["goalManager() / calculator()"]
    Tools --> T3["calculateProgress()"]
    Tools --> T4["taskManager()"]
    Tools --> T5["reminderScheduler() / planSaver()"]

    T1 & T2 & T3 & T4 & T5 --> PG[("Supabase PostgreSQL (RLS + RPCs)")]
    ExecAgent -->|Irreversible / Sensitive Actions| Approvals["Human Approval Queue (approvals table)"]
    Orch -->|Live Events| SSE["EventEmitter + SSE Stream (/api/agent/runs/:id/stream)"]
```

---

## 2. Multi-Agent Request Lifecycle

```mermaid
sequenceDiagram
    participant UI as React Frontend
    participant API as Express /api/agent/run
    participant Orch as Central Orchestrator
    participant Mem as Memory Agent
    participant Prog as Progress Agent
    participant Plan as Planning / Adaptation Agent
    participant Exec as Execution Agent
    participant DB as PostgreSQL (Supabase)

    UI->>API: POST /api/agent/run (JWT + request)
    API->>Orch: runOrchestrator({ user, request })
    Orch->>Orch: SHA-256 Dedupe Check (10s) & Intent Classification
    alt Sensitive Action (delete memories/goal, external comms)
        Orch->>Exec: createSensitiveApproval()
        Exec->>DB: Save Approval (pending) + Notification
        Orch-->>UI: status = "awaiting_approval"
    else Standard Workflow
        Orch->>Mem: memorySearch() + extractAndPersistMemories()
        Mem->>DB: Query & Upsert Memory records
        Orch->>Prog: calculateProgress()
        Prog->>DB: Aggregate Task & Goal metrics in JS
        alt goal_planning
            Orch->>Plan: generatePersonalizedRoadmap()
            Orch->>Exec: planSaver() + taskManager(create_batch) + reminderScheduler()
            Exec->>DB: Persist Goal, versioned Plan, Tasks, Reminder, Notification
        else schedule_adaptation
            Orch->>Plan: adaptUserPlanAndTasks()
            Plan->>DB: Redistribute overdue/missed tasks & trim load
        end
        Orch->>DB: Save AgentRun trace (steps + toolsUsed)
        Orch-->>UI: Return completed AgentRun + live trace
    end
```

---

## 3. Backend Module Breakdown

### 3.1 Five Specialized Agents (`backend/src/agents/`)
- **`orchestrator.js`**: Deduplicates identical requests within 10s, classifies intent (`goal_planning`, `schedule_adaptation`, `memory_query`, `progress_analysis`, `general_coaching`, or sensitive approval gates), enforces tool-call limits (`MAX_TOOL_CALLS_PER_RUN = 20`) and run timeouts (`45000ms` with cleanup), emits SSE trace events, and persists `AgentRun` records.
- **`memoryAgent.js`**: Retrieves ranked user memories via `memorySearch` and extracts durable facts from user messages while preserving manual edits (`source: 'manual'`) and flagging uncertain inferences (`verified: false`).
- **`planningAgent.js`**: Builds constraint-aware roadmaps (milestones, weekly targets, and daily tasks bounded by `user.profile.dailyAvailableMinutes`) using Gemini structured JSON or `deterministicFallbackPlan`.
- **`executionAgent.js`**: Persists goals, versioned plans (`planSaver`), batch tasks (`taskManager`), scheduled reminders (`reminderScheduler`), notifications, and sensitive-action `Approval` records.
- **`progressAgent.js`**: Invokes `calculateProgress` and records daily `progress_snapshots` rows in PostgreSQL.
- **`adaptationAgent.js`**: Detects overdue/missed/rescheduled tasks and declining trends, computes workload adjustments (`reduce_load`, `reschedule_spread`, `split_sessions`, `maintain`), redistributes overdue tasks across upcoming days (`+1` to `+4`), trims overloaded pending tasks, and increments active `Plan` versions.

### 3.2 Real Tool Registry (`backend/src/tools/toolRegistry.js`)
Every tool validates inputs with Zod, enforces `10000ms` timeouts with `finally` cleanup, supports up to 2 retries, and logs real `inputSummary`, `outputSummary`, `durationMs`, and `status` to `agent_runs.tools_used`:
1. `memorySearch`
2. `memoryStore` (`upsert`, `update`, `delete`)
3. `goalManager` (`list`, `create`, `update`)
4. `calculator` (`capacity_check`, safe recursive-descent `arithmetic`)
5. `calculateProgress`
6. `taskManager` (`create`, `create_batch`, `get`, `update`, `complete`)
7. `reminderScheduler` (`create_reminder`, `get_due_reminders`, `create_notification`)
8. `planSaver` (`save_plan`, `update_plan`, `get_active_plan`)

### 3.3 PostgreSQL Persistence, Repositories & Migrations
- **SQL Migrations (`supabase/migrations/`):**
  - `001_initial_schema.sql`: 14 relational tables (`users`, `user_profiles`, `user_preferences`, `memories`, `goals`, `milestones`, `plans`, `tasks`, `progress_snapshots`, `agent_runs`, `agent_events`, `reminders`, `notifications`, `approvals`) with UUID primary keys, foreign keys, `CHECK` constraints, indexes, and `updated_at` triggers.
  - `002_rls_policies.sql`: Row Level Security (`ENABLE ROW LEVEL SECURITY`) on all 14 tables with `public.current_app_user_id()` claim scoping.
  - `003_transactions_rpc.sql`: Atomic PL/pgSQL `SECURITY DEFINER` RPC functions (`save_versioned_plan`, `resolve_approval_atomic`).
- **Repository Layer (`backend/src/repositories/`):** Encapsulates all Supabase PostgreSQL queries (`userRepository`, `memoryRepository`, `goalRepository`, `planRepository`, `taskRepository`, `progressRepository`, `agentRunRepository`, `opsRepository`) and snake_case <-> camelCase mapping (`mappers.js`), enforcing `user_id` ownership on every read, update, and delete.

---

## 4. Security & Privacy Architecture

- **Passwords:** `bcryptjs` hashing (`cost = 10`); `password_hash` is stripped in `mapUser()` before API serialization.
- **Authentication:** Stateless JWT (`jsonwebtoken`) verified in `requireAuth`; SSE stream token query param is scoped strictly to `/stream` endpoints.
- **Validation & Hardening:** Zod request schemas (`validateBody`), `helmet`, strict `CLIENT_URL` CORS origin matching, and `express-rate-limit` (global `/api` limiter + stricter auth limiter).
- **Human-in-the-Loop Safety:** Destructive bulk operations (`DELETE /api/memories`, high-priority active `DELETE /api/goals/:id`, and sensitive chat intents) pause for explicit confirmation or `Approval` resolution.
- **Server-Side Credentials:** `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `AUTOMATION_SECRET`, and `GEMINI_API_KEY` live exclusively in `backend/.env` / server environment variables and are never bundled into `frontend/`.
