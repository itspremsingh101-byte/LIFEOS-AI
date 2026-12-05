# LIFEOS AI — Hackathon Submission Summary

## Project Title
**LIFEOS AI** — *"Your Goals. Your AI. Your Evolution."*

## Elevator Pitch
LIFEOS AI is a full-stack, memory-driven autonomous personal operating system that remembers your skills, habits, and schedule constraints in Supabase PostgreSQL, converts natural-language goals into realistic time-budgeted roadmaps, executes real backend tools with visible execution traces, tracks deterministic progress metrics, and automatically adapts upcoming schedules when sessions are missed.

---

## Core Innovations
1. **Closed-Loop 5-Agent Architecture:** Central Orchestrator coordinating **Memory**, **Planning**, **Execution**, **Progress**, and **Adaptation** agents.
2. **Real Tool Execution + Live Trace:** 8 Zod-validated backend tools (`memorySearch`, `memoryStore`, `goalManager`, `calculator`, `calculateProgress`, `taskManager`, `reminderScheduler`, `planSaver`) with retry/timeout guards and SSE trace replay.
3. **Inspectable, User-Owned Long-Term Memory:** 8 memory categories (`Profile`, `Goals`, `Preferences`, `Habits`, `Skills`, `Limitations`, `Achievements`, `Progress`) with manual edit precedence and permanent hard deletion.
4. **Deterministic Progress Engine:** Streaks, completion rates, overdue detection, and week-over-week deltas calculated strictly in JavaScript from PostgreSQL `tasks` records—zero hallucinated metrics.
5. **Human-in-the-Loop Safety & Proactive Automation:** Irreversible actions pause in an `approvals` queue (resolved transactionally via PostgreSQL RPC); hourly `node-cron`, GitHub Actions cron, and on-login catch-up keep plans alive automatically.

---

## Tech Stack
- **Frontend:** React 18, Vite 6, Tailwind CSS v4, React Router 7, Axios, Recharts, Lucide Icons
- **Backend:** Node.js, Express 4, `@supabase/supabase-js`, Supabase PostgreSQL (14 normalized tables, RLS, PL/pgSQL RPCs), Zod, JWT, bcryptjs, Helmet, express-rate-limit, node-cron
- **AI Engine:** Google Gemini Flash REST API (`gemini-3.5-flash-lite` default with model fallback + exponential backoff retries) with strict Zod output validation, 60 calls/day per-user quota, and deterministic local fallback
- **Testing:** Node built-in test runner (`node --test`), Supertest, `@electric-sql/pglite` (real PostgreSQL + RLS tests), plus headless Chrome CDP end-to-end UI verification

---

## Documentation Index
- [README.md](file:///C:/Users/saket%20Parihar/LIFEOS%20AI/README.md) — Project overview & quick start
- [ARCHITECTURE.md](file:///C:/Users/saket%20Parihar/LIFEOS%20AI/ARCHITECTURE.md) — System & sequence Mermaid diagrams, agent & schema details
- [DEPLOYMENT_GUIDE.md](file:///C:/Users/saket%20Parihar/LIFEOS%20AI/DEPLOYMENT_GUIDE.md) — Supabase PostgreSQL, Gemini API, GitHub, Render, and Vercel setup
- [DEMO_SCRIPT.md](file:///C:/Users/saket%20Parihar/LIFEOS%20AI/DEMO_SCRIPT.md) — 4-minute hackathon demo walkthrough
- [FINAL_TEST_REPORT.md](file:///C:/Users/saket%20Parihar/LIFEOS%20AI/FINAL_TEST_REPORT.md) — Complete verification evidence and test results
