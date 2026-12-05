import React, { useEffect, useState } from 'react';
import { CalendarDays, Plus, Trash2, Clock, RefreshCw, AlertTriangle, Bell } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Modal, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

export default function PlannerPage() {
  const { addToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [adapting, setAdapting] = useState(false);

  const [taskModal, setTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    duration: 45,
    priority: 'medium',
    dueDate: new Date().toISOString().slice(0, 10),
    goalId: '',
  });

  const [remForm, setRemForm] = useState({
    title: '',
    scheduledAt: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
  });

  const loadAll = async () => {
    try {
      const [tRes, rRes, gRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/reminders'),
        api.get('/goals'),
      ]);
      setTasks(tRes.data.data.tasks || []);
      setReminders(rRes.data.data.reminders || []);
      setGoals(gRes.data.data.goals || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tasks', {
        ...taskForm,
        duration: Number(taskForm.duration),
        goalId: taskForm.goalId || null,
        dueDate: new Date(`${taskForm.dueDate}T18:00:00.000Z`).toISOString(),
      });
      setTaskModal(false);
      setTaskForm({
        title: '',
        description: '',
        duration: 45,
        priority: 'medium',
        dueDate: new Date().toISOString().slice(0, 10),
        goalId: '',
      });
      addToast('Task added to planner.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleTask = async (task) => {
    const next = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await api.patch(`/tasks/${task._id}`, { status: next });
      addToast(next === 'completed' ? 'Task completed!' : 'Task marked pending.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteTask = async (id) => {
    try {
      await api.delete(`/tasks/${id}`);
      setTasks((prev) => prev.filter((t) => t._id !== id));
      addToast('Task deleted.', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAdapt = async () => {
    setAdapting(true);
    try {
      const res = await api.post('/plans/adapt', { reason: 'User triggered planner adaptation' });
      addToast(
        `${res.data.data.decision.explanation} (${res.data.data.rescheduledCount} rescheduled)`,
        'success'
      );
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAdapting(false);
    }
  };

  const handleCreateReminder = async (e) => {
    e.preventDefault();
    try {
      await api.post('/reminders', {
        title: remForm.title,
        scheduledAt: new Date(remForm.scheduledAt).toISOString(),
      });
      setRemForm({
        title: '',
        scheduledAt: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
      });
      addToast('Reminder scheduled.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'overdue') {
      return (
        t.status === 'missed' ||
        (['pending', 'in_progress'].includes(t.status) && new Date(t.dueDate) < todayStart)
      );
    }
    return t.status === filter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-violet-400" /> Daily Planner
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage daily tasks, track overdue items, schedule reminders, and adapt missed workloads.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleAdapt} disabled={adapting}>
            <RefreshCw className={`h-3.5 w-3.5 ${adapting ? 'animate-spin' : ''}`} />
            {adapting ? 'Adapting...' : 'Adapt Missed Tasks'}
          </Button>
          <Button size="sm" onClick={() => setTaskModal(true)}>
            <Plus className="h-4 w-4" /> Add Task
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'completed', 'missed', 'rescheduled', 'overdue'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
              filter === f
                ? 'bg-violet-600 text-white'
                : 'bg-[#0b1120] text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-3">
          {loading ? (
            <Skeleton className="h-64" />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No tasks match this filter"
              description="Add a new task or generate a roadmap from My Goals."
            />
          ) : (
            filteredTasks.map((task) => {
              const isOverdue =
                task.status === 'missed' ||
                (['pending', 'in_progress'].includes(task.status) &&
                  new Date(task.dueDate) < todayStart);

              return (
                <Card key={task._id} className="p-4 flex items-center gap-3.5">
                  <input
                    type="checkbox"
                    checked={task.status === 'completed'}
                    onChange={() => toggleTask(task)}
                    className="h-4 w-4 accent-violet-500 rounded cursor-pointer shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          task.status === 'completed'
                            ? 'line-through text-slate-500'
                            : 'text-white'
                        }`}
                      >
                        {task.title}
                      </span>
                      {isOverdue && (
                        <Badge tone="rose">
                          <AlertTriangle className="h-3 w-3" /> Overdue / Missed
                        </Badge>
                      )}
                      {task.status === 'rescheduled' && <Badge tone="blue">Rescheduled</Badge>}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {task.duration}m
                      </span>
                      <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                      <span className="capitalize">{task.priority} priority</span>
                      {task.goalId?.title && (
                        <span className="text-violet-400 truncate">Goal: {task.goalId.title}</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => deleteTask(task._id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    aria-label="Delete task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </Card>
              );
            })
          )}
        </div>

        {/* Reminders Sidebar */}
        <Card className="lg:col-span-4 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">Upcoming Reminders</h2>
          </div>

          <form onSubmit={handleCreateReminder} className="space-y-2.5">
            <input
              type="text"
              required
              value={remForm.title}
              onChange={(e) => setRemForm({ ...remForm, title: e.target.value })}
              placeholder="Reminder title..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <input
              type="datetime-local"
              required
              value={remForm.scheduledAt}
              onChange={(e) => setRemForm({ ...remForm, scheduledAt: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <Button type="submit" size="sm" variant="secondary" className="w-full">
              Schedule Reminder
            </Button>
          </form>

          <div className="space-y-2 pt-2 border-t border-slate-800">
            {reminders.length === 0 ? (
              <p className="text-xs text-slate-500">No reminders scheduled.</p>
            ) : (
              reminders.slice(0, 8).map((r) => (
                <div
                  key={r._id}
                  className="rounded-xl border border-slate-800 bg-[#070b15] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200 truncate">{r.title}</span>
                    <Badge tone={r.status === 'sent' ? 'emerald' : 'blue'}>{r.status}</Badge>
                  </div>
                  <p className="text-slate-500 font-mono">
                    {new Date(r.scheduledAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Create Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Task Title</label>
            <input
              type="text"
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={600}
                value={taskForm.duration}
                onChange={(e) => setTaskForm({ ...taskForm, duration: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Priority</label>
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Due Date</label>
              <input
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Link Goal (optional)</label>
              <select
                value={taskForm.goalId}
                onChange={(e) => setTaskForm({ ...taskForm, goalId: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="">None</option>
                {goals.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setTaskModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
