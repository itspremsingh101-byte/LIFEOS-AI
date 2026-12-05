import React, { useState, useEffect, useRef } from 'react';
import { Send, Bot, User as UserIcon, Sparkles, ShieldAlert, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Button, Card, Badge } from '../components/ui/Primitives.jsx';
import { LiveTracePanel } from '../components/LiveTracePanel.jsx';

const QUICK_PROMPTS = [
  'Create my 30-day learning plan.',
  'Analyze my weekly progress.',
  'Help me improve my consistency.',
  'Adjust my daily schedule.',
  'What do you remember about me?',
  'Which goal needs the most attention?',
];

export default function AgentWorkspacePage() {
  const { addToast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [runs, setRuns] = useState([]);
  const [sending, setSending] = useState(false);
  const [activeTraceId, setActiveTraceId] = useState(null);
  const bottomRef = useRef(null);

  const loadHistory = async () => {
    try {
      const res = await api.get('/agent/runs');
      const ordered = [...(res.data.data.runs || [])].reverse();
      setRuns(ordered);
      if (ordered.length > 0 && !activeTraceId) {
        setActiveTraceId(ordered[ordered.length - 1]._id);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load conversation history', 'error');
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [runs.length]);

  const handleSend = async (customPrompt) => {
    const text = (typeof customPrompt === 'string' ? customPrompt : prompt).trim();
    if (!text || sending) return;

    setPrompt('');
    setSending(true);
    try {
      const res = await api.post('/agent/run', { request: text });
      const newRun = res.data.data.agentRun;
      setRuns((prev) => [...prev.filter((r) => r._id !== newRun._id), newRun]);
      setActiveTraceId(newRun._id);
      if (newRun.status === 'awaiting_approval') {
        addToast('Sensitive action paused for your approval.', 'warning');
      } else if (newRun.status === 'completed') {
        addToast('Orchestrator execution completed.', 'success');
      }
    } catch (err) {
      addToast(err.message || 'Agent request failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const selectedRun = runs.find((r) => r._id === activeTraceId) || runs[runs.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bot className="h-6 w-6 text-violet-400" /> AI Agent Workspace
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Memory-aware orchestrator connected to real planning, task, progress, and adaptation tools.
          </p>
        </div>
        <Link to="/activity">
          <Button variant="secondary" size="sm">
            Full Execution Center <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            disabled={sending}
            onClick={() => handleSend(qp)}
            className="rounded-full border border-slate-800 bg-[#0b1120] hover:border-violet-500/50 hover:bg-violet-500/10 px-3.5 py-1.5 text-xs text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            {qp}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Conversation Panel */}
        <Card className="lg:col-span-7 flex flex-col h-[620px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {runs.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <div className="h-12 w-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mb-3">
                  <Sparkles className="h-6 w-6 text-violet-400" />
                </div>
                <p className="font-semibold text-white">Start a Goal-Driven Session</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Try: &quot;I want to become a full-stack developer in 90 days while maintaining my college studies.&quot;
                </p>
              </div>
            )}

            {runs.map((run) => (
              <div key={run._id} className="space-y-3">
                {/* User Message */}
                <div className="flex justify-end gap-2.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-violet-600/30 to-blue-600/30 border border-violet-500/30 px-4 py-2.5 text-sm text-white">
                    {run.request}
                  </div>
                  <div className="h-7 w-7 rounded-full bg-slate-800 flex items-center justify-center shrink-0 mt-1">
                    <UserIcon className="h-3.5 w-3.5 text-slate-300" />
                  </div>
                </div>

                {/* Agent Message */}
                <div
                  onClick={() => setActiveTraceId(run._id)}
                  className={`flex gap-2.5 cursor-pointer rounded-2xl p-2 transition-colors ${
                    activeTraceId === run._id ? 'bg-slate-900/50' : ''
                  }`}
                >
                  <div className="h-7 w-7 rounded-full bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-3.5 w-3.5 text-white" />
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-violet-300">LIFEOS Orchestrator</span>
                      <Badge tone="slate">{run.intent}</Badge>
                      <Badge tone="blue">{run.toolsUsed?.length || 0} tools</Badge>
                    </div>
                    <div className="rounded-2xl rounded-tl-sm border border-slate-800 bg-[#070b15] px-4 py-3 text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {run.result?.reply || run.error || 'Execution finished.'}
                    </div>
                    {run.status === 'awaiting_approval' && (
                      <Link
                        to="/notifications"
                        className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Review &amp; Approve in Notifications →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-slate-800 p-4 flex gap-2.5"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={sending}
              placeholder="Ask LIFEOS to plan a goal, analyze progress, or adapt your schedule..."
              className="flex-1 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
            <Button type="submit" disabled={sending || !prompt.trim()}>
              <Send className="h-4 w-4" />
              {sending ? 'Running...' : 'Send'}
            </Button>
          </form>
        </Card>

        {/* Live Trace Side Panel */}
        <div className="lg:col-span-5">
          {selectedRun ? (
            <LiveTracePanel run={selectedRun} />
          ) : (
            <Card className="p-6 text-center text-sm text-slate-400">
              Select or run an agent prompt to inspect live orchestrator steps and tool outputs.
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
