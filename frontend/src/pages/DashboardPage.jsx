import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Flame,
  Target,
  AlertTriangle,
  Bot,
  CalendarDays,
  ArrowRight,
  Sparkles,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(null);
  const [goals, setGoals] = useState([]);
  const [todayTasks, setTodayTasks] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [recentRuns, setRecentRuns] = useState([]);
  const [adapting, setAdapting] = useState(false);

  const loadDashboard = async () => {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const [progRes, goalsRes, tasksRes, remRes, runsRes] = await Promise.all([
        api.get('/progress?days=14'),
        api.get('/goals'),
        api.get(`/tasks?date=${todayKey}`),
        api.get('/reminders'),
        api.get('/agent/runs'),
      ]);
      setProgress(progRes.data.data);
      setGoals(goalsRes.data.data.goals || []);
      setTodayTasks(tasksRes.data.data.tasks || []);
      setReminders((remRes.data.data.reminders || []).filter((r) => r.status === 'pending').slice(0, 4));
      setRecentRuns((runsRes.data.data.runs || []).slice(0, 3));
    } catch (err) {
      addToast(err.message || 'Failed to load dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const toggleTaskComplete = async (task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await api.patch(`/tasks/${task._id}`, { status: nextStatus });
      addToast(
        nextStatus === 'completed' ? `Completed "${task.title}"` : `Reopened "${task.title}"`,
        'success'
      );
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleQuickAdapt = async () => {
    setAdapting(true);
    try {
      const res = await api.post('/plans/adapt', { reason: 'Dashboard quick adaptation' });
      addToast(
        `Schedule adapted: ${res.data.data.rescheduledCount} task(s) balanced.`,
        'success'
      );
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAdapting(false);
    }
  };

  const greetingName = user?.profile?.preferredName || user?.name || 'Explorer';
  const hour = new Date().getHours();
  const greetingPrefix = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  const activeGoals = goals.filter((g) => g.status === 'active');
  const dailyRate = progress?.todaySummary?.completionRate ?? 0;
  const weeklyRate = progress?.weeklyComparison?.thisWeekRate ?? 0;
  const streak = progress?.currentStreak ?? 0;
  const attentionCount = (progress?.overdueCount ?? 0) + (progress?.missedCount ?? 0);

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {greetingPrefix}, {greetingName}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live operational view across your goals, daily schedule, and autonomous agents.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleQuickAdapt} disabled={adapting}>
            <RefreshCw className={`h-3.5 w-3.5 ${adapting ? 'animate-spin' : ''}`} />
            {adapting ? 'Adapting...' : 'Adapt Schedule'}
          </Button>
          <Button size="sm" onClick={() => navigate('/agent')}>
            <Sparkles className="h-3.5 w-3.5" /> Ask LIFEOS Agent
          </Button>
        </div>
      </div>

      {/* Real KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Today&apos;s Completion</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-white">{dailyRate}%</p>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all"
              style={{ width: `${dailyRate}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            {progress?.todaySummary?.completed || 0} of {progress?.todaySummary?.total || 0} today&apos;s tasks
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Weekly Progress</span>
            <Target className="h-4 w-4 text-blue-400" />
          </div>
          <p className="text-3xl font-bold text-white">{weeklyRate}%</p>
          <p className="text-xs text-slate-400">
            {activeGoals.length} active goal{activeGoals.length === 1 ? '' : 's'} tracked
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Consistency Streak</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <p className="text-3xl font-bold text-white">
            {streak} <span className="text-base font-normal text-slate-400">days</span>
          </p>
          <p className="text-xs text-slate-500">Computed from completed task dates</p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Missed / Overdue</span>
            <AlertTriangle
              className={`h-4 w-4 ${attentionCount > 0 ? 'text-rose-400' : 'text-slate-500'}`}
            />
          </div>
          <p className="text-3xl font-bold text-white">{attentionCount}</p>
          <p className="text-xs text-slate-500">
            {attentionCount > 0
              ? 'Ready for Adaptation Agent rebalance'
              : 'All caught up with schedule'}
          </p>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Today's Plan */}
        <Card className="lg:col-span-7 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-violet-400" />
              <h2 className="text-base font-semibold text-white">Today&apos;s Scheduled Tasks</h2>
            </div>
            <Link to="/planner" className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1">
              Full Planner <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {todayTasks.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No tasks scheduled for today"
              description="Ask LIFEOS AI to generate a roadmap from your goals or add a focused task in Daily Planner."
              action={
                <Button size="sm" onClick={() => navigate('/agent')}>
                  Generate Today&apos;s Plan
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {todayTasks.map((task) => (
                <div
                  key={task._id}
                  className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-[#070b15] px-4 py-3"
                >
                  <input
                    type="checkbox"
                    checked={task.status === 'completed'}
                    onChange={() => toggleTaskComplete(task)}
                    className="h-4 w-4 accent-violet-500 rounded cursor-pointer"
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {task.duration} mins • {task.priority} priority
                    </p>
                  </div>
                  <Badge tone={task.status === 'completed' ? 'emerald' : 'slate'}>
                    {task.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Active Goals & AI Recommendations */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-blue-400" />
                <h2 className="text-base font-semibold text-white">Active Goals</h2>
              </div>
              <Link to="/goals" className="text-xs text-violet-400 hover:text-violet-300">
                Manage
              </Link>
            </div>

            {activeGoals.length === 0 ? (
              <EmptyState
                icon={Target}
                title="No active goals yet"
                description="Create a goal to let the Planning Agent build milestones and daily tasks."
                action={
                  <Button size="sm" onClick={() => navigate('/goals')}>
                    Create Goal
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {activeGoals.slice(0, 4).map((goal) => (
                  <div key={goal._id} className="rounded-xl border border-slate-800/80 bg-[#070b15] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white truncate">{goal.title}</p>
                      <span className="text-xs font-mono text-violet-300">
                        {goal.progressPercentage}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-violet-500 to-blue-500"
                        style={{ width: `${goal.progressPercentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* AI Recommendation & Upcoming Reminders */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Autonomous Insights & Reminders</h2>
              <Badge tone="violet">Live</Badge>
            </div>
            <div className="rounded-xl border border-violet-500/25 bg-violet-950/20 p-3.5 text-xs text-slate-300 leading-relaxed">
              {progress?.decliningTrend
                ? `Progress Agent detected ${attentionCount} missed/overdue task(s). Click "Adapt Schedule" to rebalance your upcoming days around your ${user?.profile?.dailyAvailableMinutes || 90}-min daily budget.`
                : activeGoals.length > 0
                ? `Stay consistent with your ${user?.profile?.dailyAvailableMinutes || 90}-minute daily focus blocks. Open the AI Agent workspace for roadmap updates or weekly reviews.`
                : 'Complete your first goal or ask LIFEOS AI to build a 30-day roadmap to unlock personalized insights.'}
            </div>

            {reminders.length > 0 && (
              <div className="space-y-2">
                {reminders.map((r) => (
                  <div key={r._id} className="flex items-center gap-2.5 text-xs text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span className="truncate flex-1">{r.title}</span>
                    <span className="text-slate-500 font-mono">
                      {new Date(r.scheduledAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Recent Agent Activity */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-violet-400" />
            <h2 className="text-base font-semibold text-white">Recent Agent Executions</h2>
          </div>
          <Link to="/activity" className="text-xs text-violet-400 hover:text-violet-300">
            Execution Center →
          </Link>
        </div>

        {recentRuns.length === 0 ? (
          <p className="text-sm text-slate-400">
            No agent runs recorded yet. Visit AI Agent to run your first autonomous workflow.
          </p>
        ) : (
          <div className="grid md:grid-cols-3 gap-3">
            {recentRuns.map((run) => (
              <Link
                key={run._id}
                to="/activity"
                className="rounded-xl border border-slate-800/80 bg-[#070b15] p-4 hover:border-violet-500/40 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={run.status === 'completed' ? 'emerald' : run.status === 'awaiting_approval' ? 'amber' : 'rose'}>
                    {run.status}
                  </Badge>
                  <span className="text-[11px] font-mono text-slate-500">
                    {run.toolsUsed?.length || 0} tools
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-200 line-clamp-2">{run.request}</p>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
