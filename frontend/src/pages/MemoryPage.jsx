import React, { useEffect, useState } from 'react';
import { Brain, Plus, Search, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Modal, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

const CATEGORIES = [
  'All',
  'Profile',
  'Goals',
  'Preferences',
  'Habits',
  'Skills',
  'Limitations',
  'Achievements',
  'Progress',
];

export default function MemoryPage() {
  const { addToast } = useToast();
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ category: 'Preferences', content: '', importance: 7 });
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const loadMemories = async () => {
    try {
      const params = new URLSearchParams();
      if (category !== 'All') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/memories?${params.toString()}`);
      setMemories(res.data.data.memories || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMemories();
  }, [category]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.patch(`/memories/${editing._id}`, {
          category: form.category,
          content: form.content,
          importance: Number(form.importance),
        });
        addToast('Memory updated and verified.', 'success');
      } else {
        await api.post('/memories', {
          category: form.category,
          content: form.content,
          importance: Number(form.importance),
          source: 'manual',
        });
        addToast('Memory saved to PostgreSQL.', 'success');
      }
      setModalOpen(false);
      setEditing(null);
      setForm({ category: 'Preferences', content: '', importance: 7 });
      loadMemories();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/memories/${id}`);
      setMemories((prev) => prev.filter((m) => m._id !== id));
      addToast('Memory permanently deleted from retrieval.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleClearAll = async () => {
    try {
      await api.delete('/memories', { data: { confirm: 'CLEAR_ALL_MEMORIES' } });
      setMemories([]);
      setConfirmClearOpen(false);
      addToast('All memories permanently cleared.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openEdit = (mem) => {
    setEditing(mem);
    setForm({
      category: mem.category,
      content: mem.content,
      importance: mem.importance || 6,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Brain className="h-6 w-6 text-violet-400" /> My Long-Term Memory
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect, correct, or permanently delete everything LIFEOS AI remembers about you.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {memories.length > 0 && (
            <Button variant="danger" size="sm" onClick={() => setConfirmClearOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Clear All
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setForm({ category: 'Preferences', content: '', importance: 7 });
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add Memory
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadMemories()}
              placeholder="Search memories by keyword..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 pl-10 pr-4 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
          <Button variant="secondary" size="sm" onClick={loadMemories}>
            Search
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </Card>

      {/* Memory Cards */}
      {loading ? (
        <div className="grid md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : memories.length === 0 ? (
        <EmptyState
          icon={Brain}
          title="No memories found"
          description="Add a memory manually, complete onboarding, or talk to the AI Agent."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {memories.map((mem) => (
            <Card key={mem._id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="violet">{mem.category}</Badge>
                    <Badge tone={mem.verified ? 'emerald' : 'amber'}>
                      {mem.verified ? 'Verified' : 'Unverified Inference'}
                    </Badge>
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    Imp {mem.importance}/10 • {Math.round((mem.confidence || 0.9) * 100)}%
                  </span>
                </div>
                <p className="text-sm text-slate-100 leading-relaxed">{mem.content}</p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800/80 pt-3 text-[11px] text-slate-500">
                <span>
                  Source: {mem.source} • Updated {new Date(mem.updatedAt).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEdit(mem)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    aria-label="Edit memory"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(mem._id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    aria-label="Delete memory"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Memory' : 'Add Long-Term Memory'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Memory Content</label>
            <textarea
              rows={3}
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Importance (1–10): {form.importance}
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={form.importance}
              onChange={(e) => setForm({ ...form, importance: Number(e.target.value) })}
              className="w-full accent-violet-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Memory'}</Button>
          </div>
        </form>
      </Modal>

      {/* Clear All Confirmation Modal */}
      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Confirm Permanent Deletion"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
            <p>
              This will permanently erase all {memories.length} memory records from PostgreSQL. The AI
              agent will no longer recall them from any cache or summary.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleClearAll}>
              Yes, Delete All Memories
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
