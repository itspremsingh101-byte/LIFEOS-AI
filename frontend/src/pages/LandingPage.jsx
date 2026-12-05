import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Brain,
  Cpu,
  Target,
  Activity,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Layers,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Button, Badge } from '../components/ui/Primitives.jsx';

const PREVIEW_TABS = [
  {
    id: 'trace',
    label: 'Execution Trace',
    title: 'Real-Time Orchestrator & Tool Execution',
    items: [
      { step: '01', agent: 'Orchestrator', text: 'Classified intent: 90-day goal roadmap planning' },
      { step: '02', agent: 'Memory Agent', text: 'memorySearch() → Loaded JS skill + college schedule constraint' },
      { step: '03', agent: 'Planning Agent', text: 'Generated phased milestones & 90-min daily study blocks' },
      { step: '04', agent: 'Execution Agent', text: 'planSaver() + taskManager() → Persisted 10 tasks & reminders in PostgreSQL' },
    ],
  },
  {
    id: 'memory',
    label: 'Long-Term Memory',
    title: 'Inspectable, Editable, User-Owned Memory',
    items: [
      { step: 'Skills', agent: 'Verified', text: 'Strong JavaScript ES6 & React fundamentals (Confidence: 95%)' },
      { step: 'Limits', agent: 'Verified', text: 'College classes 9 AM – 4 PM on weekdays (Importance: 9/10)' },
      { step: 'Prefs', agent: 'Manual', text: '45-minute focused evening sprints (Editable & Deletable)' },
    ],
  },
  {
    id: 'adapt',
    label: 'Adaptive Engine',
    title: 'Automatic Recovery When Life Gets Busy',
    items: [
      { step: 'Detect', agent: 'Progress Agent', text: 'Detected 3 missed DSA sessions & 42% completion drop' },
      { step: 'Diagnose', agent: 'Adaptation Agent', text: 'Daily 90-min load too heavy during exam week' },
      { step: 'Adjust', agent: 'Execution Agent', text: 'Reduced block to 35 mins & spread overdue tasks over 4 days' },
    ],
  },
];

const AGENTS = [
  {
    name: 'Memory Agent',
    role: 'Categorized Long-Term Recall',
    desc: 'Extracts durable facts, prevents duplicates, scores relevance by keyword/importance/recency, and strictly honors user edits and hard deletions.',
  },
  {
    name: 'Planning Agent',
    role: 'Constraint-Aware Roadmaps',
    desc: 'Transforms natural-language goals into structured milestones, weekly targets, and daily tasks bounded by your real available minutes.',
  },
  {
    name: 'Execution Agent',
    role: 'Real Tool Invocation',
    desc: 'Executes PostgreSQL-backed tools (Plan Saver, Task Manager, Reminder Scheduler) with retry handling and human approval gates.',
  },
  {
    name: 'Progress Agent',
    role: 'Deterministic Metrics',
    desc: 'Computes real completion rates, streaks, overdue counts, and week-over-week deltas in deterministic JavaScript—never hallucinated numbers.',
  },
  {
    name: 'Adaptation Agent',
    role: 'Autonomous Course Correction',
    desc: 'Detects missed sessions and unrealistic workloads, redistributes overdue tasks across upcoming days, and versions your active plan.',
  },
];

export default function LandingPage() {
  const [activeTab, setActiveTab] = useState('trace');
  const currentPreview = PREVIEW_TABS.find((t) => t.id === activeTab) || PREVIEW_TABS[0];

  return (
    <div className="min-h-screen bg-[#06080f] text-slate-100 overflow-x-hidden">
      {/* Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute top-0 left-1/4 h-[500px] w-[500px] rounded-full bg-violet-600/12 blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 h-[420px] w-[420px] rounded-full bg-blue-600/12 blur-[120px]" />
      </div>

      {/* Navbar */}
      <header className="relative z-10 border-b border-slate-800/70 bg-[#06080f]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center shadow-lg shadow-violet-950/60">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-white">LIFEOS AI</span>
              <span className="hidden sm:inline ml-2 text-xs text-slate-400">
                Your Goals. Your AI. Your Evolution.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/auth" className="text-sm text-slate-300 hover:text-white px-3 py-2">
              Sign In
            </Link>
            <Link to="/auth?mode=register">
              <Button size="sm">
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <Badge tone="violet">Autonomous Multi-Agent Personal OS</Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
              Meet the AI That{' '}
              <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
                Actually Knows You.
              </span>
            </h1>
            <p className="text-lg text-slate-300 leading-relaxed max-w-xl">
              An autonomous personal agent that remembers your goals, plans your journey, tracks your
              progress and evolves with you.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link to="/auth?mode=register">
                <Button size="lg">
                  Build Your Future With LIFEOS <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#architecture">
                <Button variant="secondary" size="lg">
                  Explore Agent Architecture
                </Button>
              </a>
            </div>
            <div className="flex flex-wrap gap-6 pt-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Visible Tool Traces
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Inspectable PostgreSQL Memory
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Human Approval Gates
              </span>
            </div>
          </div>

          {/* Interactive Product Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-800/90 bg-[#0b1120]/95 p-5 shadow-2xl shadow-violet-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 text-xs font-mono text-slate-400">lifeos-orchestrator</span>
                </div>
                <div className="flex gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
                  {PREVIEW_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 space-y-3">
                <p className="text-sm font-semibold text-white">{currentPreview.title}</p>
                {currentPreview.items.map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-[#070b15] p-3 text-xs"
                  >
                    <span className="font-mono font-semibold text-violet-400 shrink-0 min-w-[46px]">
                      {item.step}
                    </span>
                    <div className="space-y-0.5">
                      <span className="font-semibold text-blue-300">{item.agent}</span>
                      <p className="text-slate-300 leading-relaxed">{item.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="relative z-10 border-t border-slate-800/70 bg-[#080d1a]/60 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Not a Stateless Chatbot. A Closed-Loop Operating System.
            </h2>
            <p className="mt-2 text-slate-400 text-sm">
              Every request flows through memory retrieval, structured planning, real database tools, and deterministic progress evaluation.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { icon: Brain, title: '1. Remember', desc: 'Builds structured long-term memory across 8 categories with confidence & importance.' },
              { icon: Target, title: '2. Plan', desc: 'Breaks goals into milestones, weekly targets, and daily tasks matching your hours.' },
              { icon: Activity, title: '3. Execute & Track', desc: 'Persists tasks and reminders in PostgreSQL and computes real streaks & rates.' },
              { icon: RefreshCw, title: '4. Adapt', desc: 'Detects missed sessions and automatically rebalances upcoming workloads.' },
            ].map((step) => (
              <div key={step.title} className="rounded-2xl border border-slate-800 bg-[#0b1120] p-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <step.icon className="h-5 w-5 text-violet-400" />
                </div>
                <h3 className="font-semibold text-white">{step.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Agent Architecture */}
      <section id="architecture" className="relative z-10 py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <Badge tone="blue">5 Specialized Backend Agents</Badge>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-white">
              Central Orchestrator + Real Tool Registry
            </h2>
          </div>
          <p className="text-sm text-slate-400 max-w-md">
            Token-efficient single-model orchestration with Zod schema validation, retry limits, and live SSE execution traces.
          </p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {AGENTS.map((agent) => (
            <div key={agent.name} className="rounded-2xl border border-slate-800/90 bg-[#0b1120]/90 p-6 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{agent.name}</span>
                <Cpu className="h-4 w-4 text-blue-400" />
              </div>
              <p className="text-xs font-medium text-violet-400">{agent.role}</p>
              <p className="text-sm text-slate-400 leading-relaxed">{agent.desc}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/40 to-blue-950/30 p-6 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Proactive Automation</span>
              <Clock className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="text-xs font-medium text-emerald-400">node-cron + GitHub Actions + Catch-up</p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Runs daily timezone-aware checks, fires due reminders, detects missed tasks, and triggers catch-up jobs when you log in.
            </p>
          </div>
        </div>
      </section>

      {/* Privacy & Security */}
      <section className="relative z-10 border-t border-slate-800/70 bg-[#080d1a]/60 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <Badge tone="emerald">Privacy & Safety Architecture</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Your Memory. Your Approvals. Zero Black Boxes.
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every query is strictly scoped to your authenticated JWT user ID with Row Level Security. Deleting a memory removes it permanently from PostgreSQL retrieval—never resurrected from hidden caches. Irreversible actions require explicit human approval.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { icon: ShieldCheck, title: 'Human-in-the-Loop', text: 'Deleting all memories or critical goals pauses for explicit approval.' },
              { icon: Layers, title: 'Backend-Only AI Keys', text: 'Gemini API keys stay on the server—never exposed to browser clients.' },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-slate-800 bg-[#0b1120] p-5 space-y-2">
                <item.icon className="h-5 w-5 text-emerald-400" />
                <h4 className="font-semibold text-sm text-white">{item.title}</h4>
                <p className="text-xs text-slate-400 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA & Footer */}
      <footer className="relative z-10 border-t border-slate-800/80 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="text-lg font-bold text-white">Build Your Future With LIFEOS</h3>
            <p className="text-xs text-slate-400 mt-1">
              LIFEOS AI — Autonomous Personal Operating System
            </p>
          </div>
          <Link to="/auth?mode=register">
            <Button>
              Launch LIFEOS AI <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </footer>
    </div>
  );
}
