import React, { useEffect, useState } from 'react';
import { Target, Plus, Sparkles, Pause, Play, CheckCircle2, Trash2, Map } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Modal, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

export default function GoalsPage() {
  const { addToast } = useToast();
  const [goals, setGoals] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generatingFor, setGeneratingFor] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'career',
    priority: 'high',
    deadline: '',
  });

  const loadData = async () => {
    try {
      const [gRes, pRes] = await Promise.all([api.get('/goals'), api.get('/plans')]);
      setGoals(gRes.data.data.goals || []);
      setPlans(pRes.data.data.plans || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateGoal = async (e) => {
    e.preventDefault();
    try {
      await api.post('/goals', {
        title: form.title,
        description: form.description,
        category: form.category,
        priority: form.priority,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      });
      setModalOpen(false);
      setForm({ title: '', description: '', category: 'career', priority: 'high', deadline: '' });
      addToast('Goal created in PostgreSQL.', 'success');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleGenerateRoadmap = async (goal) => {
    setGeneratingFor(goal._id);
    try {
      const res = await api.post('/plans/generate', {
        goalId: goal._id,
        durationDays: 30,
      });
      addToast(
        `Generated roadmap with ${res.data.data.tasksCreated} tasks!`,
        'success'
      );
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setGeneratingFor(null);
    }
  };

  const updateStatus = async (goal, status) => {
    try {
      await api.patch(`/goals/${goal._id}`, { status });
      addToast(`Goal marked ${status}.`, 'info');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleMilestone = async (goal, milestoneId) => {
    const updatedMilestones = (goal.milestones || []).map((m) =>
      m._id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    try {
      await api.patch(`/goals/${goal._id}`, { milestones: updatedMilestones });
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeleteGoal = async (goal) => {
    try {
      await api.delete(`/goals/${goal._id}?confirm=true`);
      setConfirmDeleteGoal(null);
      addToast('Goal deleted.', 'success');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Target className="h-6 w-6 text-violet-400" /> Goals &amp; AI Roadmaps
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Turn long-term ambitions into phased milestones, roadmaps, and real daily tasks.
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Goal
        </Button>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Create your first goal and let the Planning Agent generate a tailored roadmap."
          action={<Button onClick={() => setModalOpen(true)}>Create First Goal</Button>}
        />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const goalPlan = plans.find(
              (p) => p.status === 'active' && p.goalId && (p.goalId._id || p.goalId) === goal._id
            );
            return (
              <Card key={goal._id} className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="violet">{goal.category}</Badge>
                      <Badge tone={goal.status === 'active' ? 'emerald' : 'amber'}>{goal.status}</Badge>
                      <Badge tone="slate">{goal.priority}</Badge>
                    </div>
                    <h3 className="text-lg font-semibold text-white">{goal.title}</h3>
                    {goal.description && (
                      <p className="text-xs text-slate-400 leading-relaxed">{goal.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setConfirmDeleteGoal(goal)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    aria-label="Delete goal"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>
                      Tasks Completed: {goal.completedTasks || 0}/{goal.totalTasks || 0}
                    </span>
                    <span className="font-mono text-violet-300">{goal.progressPercentage || 0}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-blue-500"
                      style={{ width: `${goal.progressPercentage || 0}%` }}
                    />
                  </div>
                </div>

                {/* Milestones */}
                {(goal.milestones || []).length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800/80 pt-3">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Milestones
                    </p>
                    {goal.milestones.map((m) => (
                      <label key={m._id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={m.completed}
                          onChange={() => toggleMilestone(goal, m._id)}
                          className="accent-violet-500 rounded"
                        />
                        <span className={m.completed ? 'line-through text-slate-500' : ''}>
                          {m.title}
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                {/* Active Roadmap Preview */}
                {goalPlan && (
                  <div className="rounded-xl border border-blue-500/20 bg-blue-950/15 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-blue-300 font-medium">
                      <span className="flex items-center gap-1.5">
                        <Map className="h-3.5 w-3.5" /> {goalPlan.title}
                      </span>
                      <span className="font-mono">v{goalPlan.version}</span>
                    </div>
                    <p className="text-slate-400">{goalPlan.summary}</p>
                    {goalPlan.adaptationReason && (
                      <p className="text-amber-300/90">Adapted: {goalPlan.adaptationReason}</p>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => handleGenerateRoadmap(goal)}
                    disabled={generatingFor === goal._id}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {generatingFor === goal._id ? 'Planning...' : 'Generate AI Roadmap'}
                  </Button>
                  {goal.status === 'active' ? (
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(goal, 'paused')}>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(goal, 'active')}>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  {goal.status !== 'completed' && (
                    <Button size="sm" variant="ghost" onClick={() => updateStatus(goal, 'completed')}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create New Goal">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Goal Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Become a full-stack developer in 90 days"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Description / Context</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="career">Career</option>
                <option value="study">Study</option>
                <option value="fitness">Fitness</option>
                <option value="finance">Finance</option>
                <option value="productivity">Productivity</option>
                <option value="personal">Personal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Target Deadline (optional)</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Goal</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmDeleteGoal)}
        onClose={() => setConfirmDeleteGoal(null)}
        title="Confirm Goal Deletion"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Are you sure you want to permanently delete{' '}
            <span className="font-semibold text-white">&quot;{confirmDeleteGoal?.title}&quot;</span>?
            {['high', 'critical'].includes(confirmDeleteGoal?.priority) &&
              confirmDeleteGoal?.status === 'active' &&
              ' This is an active high-priority goal.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDeleteGoal(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => handleDeleteGoal(confirmDeleteGoal)}>
              Delete Goal
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
