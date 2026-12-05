import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { BarChart3, Flame, TrendingUp, AlertCircle } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Badge, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

export default function ProgressPage() {
  const { addToast } = useToast();
  const [days, setDays] = useState(14);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await api.get(`/progress?days=${days}`);
        if (active) setStats(res.data.data);
      } catch (err) {
        addToast(err.message, 'error');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [days]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid md:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-violet-400" /> Progress Analytics
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Deterministic performance charts computed directly from your PostgreSQL task records.
          </p>
        </div>

        <div className="flex gap-1.5 bg-[#0b1120] p-1 rounded-xl border border-slate-800">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                days === d ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 space-y-1">
          <p className="text-xs text-slate-400">Overall Completion</p>
          <p className="text-2xl font-bold text-white">{stats?.overallCompletionRate || 0}%</p>
          <p className="text-xs text-slate-500">
            {stats?.completedCount || 0} / {stats?.totalTasks || 0} tasks
          </p>
        </Card>
        <Card className="p-5 space-y-1">
          <p className="text-xs text-slate-400 flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-amber-400" /> Current Streak
          </p>
          <p className="text-2xl font-bold text-white">{stats?.currentStreak || 0} days</p>
          <p className="text-xs text-slate-500">Consecutive active days</p>
        </Card>
        <Card className="p-5 space-y-1">
          <p className="text-xs text-slate-400 flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-blue-400" /> Weekly Delta
          </p>
          <p className="text-2xl font-bold text-white">
            {(stats?.weeklyComparison?.delta || 0) >= 0 ? '+' : ''}
            {stats?.weeklyComparison?.delta || 0}%
          </p>
          <p className="text-xs text-slate-500">
            This week {stats?.weeklyComparison?.thisWeekRate || 0}% vs prior{' '}
            {stats?.weeklyComparison?.prevWeekRate || 0}%
          </p>
        </Card>
        <Card className="p-5 space-y-1">
          <p className="text-xs text-slate-400 flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-rose-400" /> Missed &amp; Overdue
          </p>
          <p className="text-2xl font-bold text-white">
            {(stats?.missedCount || 0) + (stats?.overdueCount || 0)}
          </p>
          <Badge tone={stats?.decliningTrend ? 'rose' : 'emerald'}>
            {stats?.decliningTrend ? 'Declining Trend Detected' : 'Healthy Pace'}
          </Badge>
        </Card>
      </div>

      {stats?.totalTasks === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No task analytics data yet"
          description="Create or generate tasks in Daily Planner or My Goals to populate real completion and consistency charts."
        />
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Completion Trend Chart */}
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Daily Completion Rate (%)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.dailySeries}>
                  <defs>
                    <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1120',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completionRate"
                    name="Completion %"
                    stroke="#8b5cf6"
                    fillOpacity={1}
                    fill="url(#colorRate)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Completed vs Missed Bar Chart */}
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Completed vs Missed Tasks</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1120',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="missed" name="Missed/Overdue" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Goal Completion Breakdown */}
          {stats.goalBreakdown?.length > 0 && (
            <Card className="p-6 space-y-4 lg:col-span-2">
              <h2 className="text-base font-semibold text-white">Goal Completion Breakdown</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.goalBreakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={11} />
                    <YAxis
                      dataKey="title"
                      type="category"
                      width={180}
                      stroke="#94a3b8"
                      fontSize={11}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b1120',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar
                      dataKey="completionRate"
                      name="Completion %"
                      fill="#3b82f6"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
