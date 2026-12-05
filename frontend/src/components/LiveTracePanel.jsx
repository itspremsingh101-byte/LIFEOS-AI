import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Cpu, Wrench, Clock } from 'lucide-react';
import { Badge } from './ui/Primitives.jsx';

export function LiveTracePanel({ run, compact = false }) {
  if (!run) return null;

  const statusTone = {
    completed: 'emerald',
    running: 'blue',
    awaiting_approval: 'amber',
    failed: 'rose',
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#070b15] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-violet-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Execution Trace
          </span>
          <Badge tone={statusTone[run.status] || 'slate'}>{run.status}</Badge>
          {run.usedFallback && <Badge tone="amber">Deterministic Fallback</Badge>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(run.agentsSelected || []).map((agent) => (
            <Badge key={agent} tone="violet">
              {agent}
            </Badge>
          ))}
        </div>
      </div>

      {run.planningSummary && (
        <p className="text-xs text-slate-400">
          <span className="text-slate-300 font-medium">Plan Summary:</span> {run.planningSummary}
        </p>
      )}

      {/* Steps Timeline */}
      <div className="space-y-1.5">
        {(run.steps || []).slice(compact ? -6 : 0).map((step) => (
          <div
            key={`${step.stepNumber}-${step.phase}`}
            className="flex items-start gap-2.5 text-xs rounded-lg px-2.5 py-1.5 bg-slate-900/50 border border-slate-800/50"
          >
            <span className="font-mono text-violet-400 shrink-0">
              {String(step.stepNumber).padStart(2, '0')}.
            </span>
            {step.status === 'error' ? (
              <XCircle className="h-3.5 w-3.5 text-rose-400 mt-0.5 shrink-0" />
            ) : step.status === 'warning' ? (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400 mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <span className="font-medium text-slate-200 mr-1.5">[{step.agent}]</span>
              <span className="text-slate-300">{step.message}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Real Tool Executions */}
      {Array.isArray(run.toolsUsed) && run.toolsUsed.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <Wrench className="h-3.5 w-3.5 text-blue-400" />
            <span>Real Tool Executions ({run.toolsUsed.length})</span>
          </div>
          <div className="grid gap-2">
            {run.toolsUsed.map((tool, idx) => (
              <div
                key={`${tool.toolName}-${idx}`}
                className="rounded-lg border border-slate-800/80 bg-[#0b1120] p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-blue-300">{tool.toolName}()</span>
                    <Badge tone={tool.status === 'success' ? 'emerald' : 'rose'}>
                      {tool.status}
                    </Badge>
                    {tool.retries > 0 && <Badge tone="amber">retries: {tool.retries}</Badge>}
                  </div>
                  <p className="text-slate-400 truncate">Input: {tool.inputSummary}</p>
                  <p className="text-slate-200">
                    {tool.status === 'success' ? `Output: ${tool.outputSummary}` : `Error: ${tool.error}`}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-slate-500 font-mono shrink-0">
                  <Clock className="h-3 w-3" />
                  <span>{tool.durationMs}ms</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
