import React, { useEffect, useState } from 'react';
import { Activity, RefreshCw, Radio } from 'lucide-react';
import { api, streamAgentRun } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';
import { LiveTracePanel } from '../components/LiveTracePanel.jsx';

export default function AgentActivityPage() {
  const { addToast } = useToast();
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null);
  const [loading, setLoading] = useState(true);
  const [streaming, setStreaming] = useState(false);

  const loadRuns = async () => {
    try {
      const res = await api.get('/agent/runs');
      const list = res.data.data.runs || [];
      setRuns(list);
      if (list.length > 0 && !selectedRun) {
        setSelectedRun(list[0]);
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns();
  }, []);

  const streamTrace = (runId) => {
    setStreaming(true);
    streamAgentRun(runId, (eventName, eventData) => {
      let payload;
      try {
        payload = JSON.parse(eventData);
      } catch {
        return;
      }

      if (eventName === 'snapshot') {
        setSelectedRun((prev) => ({
          ...(prev || {}),
          _id: payload.runId,
          status: payload.status,
          request: payload.request,
          planningSummary: payload.planningSummary,
          agentsSelected: payload.agentsSelected || [],
          steps: [],
          toolsUsed: [],
        }));
      } else if (eventName === 'step') {
        setSelectedRun((prev) => {
          if (!prev) return prev;
          const exists = (prev.steps || []).some((s) => s.stepNumber === payload.stepNumber);
          if (exists) return prev;
          return { ...prev, steps: [...(prev.steps || []), payload] };
        });
      } else if (eventName === 'tool') {
        setSelectedRun((prev) =>
          prev ? { ...prev, toolsUsed: [...(prev.toolsUsed || []), payload] } : prev
        );
      } else if (eventName === 'complete') {
        if (payload.agentRun) setSelectedRun(payload.agentRun);
        setStreaming(false);
      } else if (eventName === 'error') {
        setStreaming(false);
      }
    }).catch((error) => {
      setStreaming(false);
      addToast(error.message || 'Unable to stream execution trace', 'error');
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Activity className="h-6 w-6 text-violet-400" /> Agent Execution Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect persisted orchestrator traces, selected agents, real tool inputs/outputs, retries, and timings.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadRuns}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Runs
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-80" />
      ) : runs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No execution traces yet"
          description="Send a request in the AI Agent workspace to inspect live multi-agent traces and tool calls."
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Runs List */}
          <Card className="lg:col-span-4 p-3 space-y-2 max-h-[680px] overflow-y-auto">
            {runs.map((run) => {
              const active = selectedRun?._id === run._id;
              return (
                <button
                  key={run._id}
                  onClick={() => setSelectedRun(run)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-violet-600/15 border-violet-500/40'
                      : 'bg-[#070b15] border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      tone={
                        run.status === 'completed'
                          ? 'emerald'
                          : run.status === 'awaiting_approval'
                          ? 'amber'
                          : run.status === 'running'
                          ? 'blue'
                          : 'rose'
                      }
                    >
                      {run.status}
                    </Badge>
                    <span className="text-[11px] font-mono text-slate-500">
                      {new Date(run.startedAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-200 line-clamp-2">{run.request}</p>
                  <p className="text-[11px] text-slate-500">
                    Intent: {run.intent} • {run.toolsUsed?.length || 0} tool calls
                  </p>
                </button>
              );
            })}
          </Card>

          {/* Selected Trace Inspector */}
          <div className="lg:col-span-8 space-y-4">
            {selectedRun && (
              <>
                <Card className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-400 uppercase tracking-wider">User Request</p>
                      <h2 className="text-base font-semibold text-white mt-0.5">
                        {selectedRun.request}
                      </h2>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => streamTrace(selectedRun._id)}
                      disabled={streaming}
                    >
                      <Radio className={`h-3.5 w-3.5 ${streaming ? 'animate-pulse text-emerald-400' : ''}`} />
                      {streaming ? 'Streaming SSE...' : 'Replay via SSE'}
                    </Button>
                  </div>
                  {selectedRun.result?.reply && (
                    <div className="rounded-xl border border-slate-800 bg-[#070b15] p-3.5 text-xs text-slate-300 whitespace-pre-wrap">
                      {selectedRun.result.reply}
                    </div>
                  )}
                </Card>

                <LiveTracePanel run={selectedRun} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
