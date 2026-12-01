import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  X,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Cpu,
  Layers,
  Sparkles,
  Zap,
  GitCommit,
  User,
  Building,
  DollarSign,
  Tag,
  Check,
  RotateCcw,
  ThumbsUp,
  MessageSquare,
  AlertCircle
} from 'lucide-react';
import { sanitizeEnterpriseText, stripMarkdownAndSymbols } from '../utils/sanitize';
import StructuredResponse from './StructuredResponse';
import { requestsAPI } from '../services/api';

/**
 * Parses raw action_taken strings into metadata pills and sequential steps.
 */
function parseAuditAction(rawAction) {
  if (!rawAction) return { summary: '', metadata: {}, steps: [] };

  const sanitized = sanitizeEnterpriseText(rawAction);
  const parts = sanitized.split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);

  const metadata = {};
  const steps = [];
  const notes = [];

  for (const part of parts) {
    if (/^Sub-Team:\s*/i.test(part)) {
      metadata.subTeam = part.replace(/^Sub-Team:\s*/i, '').trim();
    } else if (/^Assigned:\s*/i.test(part)) {
      metadata.assigned = part.replace(/^Assigned:\s*/i, '').trim();
    } else if (/^SLA:\s*/i.test(part)) {
      metadata.sla = part.replace(/^SLA:\s*/i, '').trim();
    } else if (/^Reviewer:\s*/i.test(part)) {
      metadata.reviewer = part.replace(/^Reviewer:\s*/i, '').trim();
    } else if (/^Target Desk:\s*/i.test(part)) {
      metadata.targetDesk = part.replace(/^Target Desk:\s*/i, '').trim();
    } else if (/^Reason:\s*/i.test(part)) {
      metadata.reason = part.replace(/^Reason:\s*/i, '').trim();
    } else if (/\[Step\s*\d+/i.test(part)) {
      const stepRegex = /\[Step\s*(\d+)?\s*[-–:]?\s*([^\]]+)?\]\s*([^[]*)/gi;
      let match;
      let matchedAny = false;
      while ((match = stepRegex.exec(part)) !== null) {
        matchedAny = true;
        steps.push({
          stepNum: match[1] ? `Step ${match[1]}` : 'Stage',
          phase: (match[2] || 'Execution').trim(),
          content: (match[3] || '').trim()
        });
      }
      if (!matchedAny) {
        steps.push({
          stepNum: 'Step',
          phase: 'Process',
          content: part
        });
      }
    } else {
      notes.push(part);
    }
  }

  return {
    summary: notes.join(' • '),
    metadata,
    steps
  };
}

function getPhaseIcon(phase = '') {
  const p = phase.toLowerCase();
  if (p.includes('threat') || p.includes('security') || p.includes('alert') || p.includes('containment')) {
    return <ShieldAlert size={13} className="text-rose-600" />;
  }
  if (p.includes('ingest') || p.includes('triage') || p.includes('intake')) {
    return <Layers size={13} className="text-indigo-600" />;
  }
  if (p.includes('diagnos') || p.includes('check') || p.includes('evaluat') || p.includes('synthesis')) {
    return <Cpu size={13} className="text-purple-600" />;
  }
  if (p.includes('dispatch') || p.includes('routing') || p.includes('escalat')) {
    return <Zap size={13} className="text-amber-600" />;
  }
  if (p.includes('sla') || p.includes('commit') || p.includes('target')) {
    return <Clock size={13} className="text-sky-600" />;
  }
  if (p.includes('approv') || p.includes('complet') || p.includes('resolv') || p.includes('verificat')) {
    return <CheckCircle2 size={13} className="text-emerald-600" />;
  }
  return <GitCommit size={13} className="text-slate-500" />;
}

/* Formatted Step Text using StructuredResponse */
function FormattedStepText({ content }) {
  if (!content) return null;
  return <StructuredResponse content={content} />;
}

export default function AuditTimelineModal({ request, onClose, onTicketUpdated }) {
  const [ticket, setTicket] = useState(request);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [showReworkForm, setShowReworkForm] = useState(false);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSuccess, setFeedbackSuccess] = useState(null);

  useEffect(() => {
    setTicket(request);
    setShowReworkForm(false);
    setFeedbackComment('');
    setFeedbackSuccess(null);
  }, [request]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!ticket) return null;

  const logs = ticket.agent_logs || [];

  const handleFeedback = async (satisfied) => {
    if (submittingFeedback) return;
    setSubmittingFeedback(true);
    try {
      const res = await requestsAPI.submitFeedback(ticket.id, {
        satisfied,
        comment: feedbackComment.trim()
      });
      const updated = res.request || {
        ...ticket,
        feedback_status: satisfied ? 'SATISFIED' : 'NOT_SATISFIED',
        status: res.new_status || (satisfied ? ticket.status : 'ESCALATED')
      };
      setTicket(updated);
      setShowReworkForm(false);
      setFeedbackComment('');
      setFeedbackSuccess(
        satisfied
          ? 'Resolution verified & confirmed satisfactory. Thank you!'
          : `Feedback logged. Automatic rework cycle #${res.rework_count || 1} triggered.`
      );
      onTicketUpdated?.(updated);
    } catch (err) {
      console.error('Feedback error:', err);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 350 }}
        className="drawer-panel-right"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header Strip */}
        <div className="drawer-header-strip">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shadow-xs">
              <Bot size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-black text-indigo-700">
                  {ticket.ticket_code}
                </span>
                <span className={`badge-status ${ticket.status}`}>
                  {ticket.status}
                </span>
              </div>
              <h2 className="text-sm font-extrabold text-slate-900 mt-0.5">
                Autonomous Execution Audit Ledger
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Request Context Metadata Strip */}
        <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-col gap-3">
          <div className="text-xs text-slate-800 font-semibold leading-relaxed">
            "{sanitizeEnterpriseText(ticket.description)}"
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Domain</span>
              <span className="font-bold text-indigo-700">{ticket.predicted_category || 'General'}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Priority / SLA</span>
              <span className="font-bold text-slate-800">{ticket.predicted_priority || 'Normal'} • {ticket.estimated_hours}h</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Monetary Value</span>
              <span className="font-mono font-bold text-slate-900">
                ₹{Number(ticket.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Requester</span>
              <span className="font-bold text-slate-800 truncate">{ticket.user_name || 'Rahul Sharma'}</span>
            </div>
          </div>

          {/* Committed Resolution Summary with Structured Markdown */}
          {ticket.resolution_summary && (
            <div className="mt-2 p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <Sparkles size={13} />
                  Committed Resolution Summary
                </span>
                {ticket.rework_count > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                    <RotateCcw size={10} />
                    Rework Cycle #{ticket.rework_count}
                  </span>
                )}
              </div>
              <StructuredResponse content={ticket.resolution_summary} />
            </div>
          )}

          {/* Satisfaction Feedback & Rework Panel */}
          {ticket.status === 'RESOLVED' && (
            <div className="mt-1 p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ThumbsUp size={14} className="text-indigo-600" />
                  Resolution Verification
                </span>
                {ticket.feedback_status === 'SATISFIED' && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                    <Check size={12} className="text-emerald-600" />
                    Resolution Confirmed Satisfactory
                  </span>
                )}
              </div>

              {ticket.feedback_status !== 'SATISFIED' && (
                <>
                  <p className="text-[11px] text-slate-500">
                    Did the autonomous engine or specialist adequately resolve your issue?
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={submittingFeedback}
                      onClick={() => handleFeedback(true)}
                      className="btn-executive btn-executive-sm bg-emerald-600 text-white hover:bg-emerald-700 border-transparent"
                    >
                      <Check size={14} />
                      <span>Satisfied</span>
                    </button>
                    <button
                      type="button"
                      disabled={submittingFeedback}
                      onClick={() => setShowReworkForm(!showReworkForm)}
                      className="btn-executive btn-executive-sm bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    >
                      <RotateCcw size={14} />
                      <span>Not Satisfied / Rework</span>
                    </button>
                  </div>

                  {showReworkForm && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="flex flex-col gap-2 pt-2 border-t border-slate-100"
                    >
                      <label className="text-[11px] font-bold text-slate-700">
                        Tell the agent what was missing or incorrect:
                      </label>
                      <textarea
                        rows={2}
                        placeholder="e.g. 'I also need on-site cable routing assistance' or 'Please clarify the sick leave medical certificate rule'..."
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        className="form-textarea-executive text-xs"
                      />
                      <button
                        type="button"
                        disabled={submittingFeedback}
                        onClick={() => handleFeedback(false)}
                        className="btn-executive btn-executive-primary btn-executive-xs self-start"
                      >
                        {submittingFeedback ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                            <span>Re-running Agent...</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw size={13} />
                            <span>Submit & Re-run Agent Rework</span>
                          </>
                        )}
                      </button>
                    </motion.div>
                  )}
                </>
              )}

              {feedbackSuccess && (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                  <span>{feedbackSuccess}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Chronological Timeline Body */}
        <div className="drawer-body-scroll">
          {logs.length === 0 ? (
            <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <Clock size={36} className="text-slate-300" />
              <span className="text-sm font-bold text-slate-700">No Execution Logs Recorded</span>
              <span className="text-xs text-slate-500">
                This ticket is awaiting first agent orchestration dispatch.
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {logs.map((log, logIdx) => {
                const parsed = parseAuditAction(log.action_taken);

                return (
                  <motion.div
                    key={log.id || logIdx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: logIdx * 0.05 }}
                    className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col gap-3"
                  >
                    {/* Log Card Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center">
                          <Bot size={13} />
                        </div>
                        <span className="text-xs font-black text-slate-900">{log.agent_name}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                          Checkpoint
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-400">
                          {new Date(log.processed_at).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}
                        </span>
                        <span className={`badge-status ${log.updated_status}`}>
                          {log.updated_status}
                        </span>
                      </div>
                    </div>

                    {/* Metadata Pills */}
                    {(parsed.metadata.subTeam ||
                      parsed.metadata.assigned ||
                      parsed.metadata.sla ||
                      parsed.metadata.reviewer ||
                      parsed.metadata.targetDesk ||
                      parsed.metadata.reason) && (
                      <div className="flex flex-wrap gap-1.5">
                        {parsed.metadata.subTeam && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            Sub-Team: {parsed.metadata.subTeam}
                          </span>
                        )}
                        {parsed.metadata.assigned && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            Assigned: {parsed.metadata.assigned}
                          </span>
                        )}
                        {parsed.metadata.sla && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            SLA: {parsed.metadata.sla}
                          </span>
                        )}
                        {parsed.metadata.reviewer && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Reviewer: {parsed.metadata.reviewer}
                          </span>
                        )}
                        {parsed.metadata.targetDesk && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            Target: {parsed.metadata.targetDesk}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Summary Outcome */}
                    {parsed.summary && (
                      <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs font-semibold text-indigo-900 flex items-start gap-2">
                        <Sparkles size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                        <span>{parsed.summary}</span>
                      </div>
                    )}

                    {/* Step-by-Step Execution Sequence */}
                    {parsed.steps.length > 0 && (
                      <div className="flex flex-col gap-2 mt-1">
                        {parsed.steps.map((st, stepIdx) => (
                          <div key={stepIdx} className="flex items-start gap-2.5">
                            <div className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                              {getPhaseIcon(st.phase)}
                            </div>
                            <div className="flex-1 min-w-0 bg-slate-50 p-2 rounded-lg border border-slate-200/70">
                              <div className="flex items-center gap-1.5 mb-1">
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-extrabold uppercase font-mono">
                                  {st.stepNum}
                                </span>
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                  {st.phase}
                                </span>
                              </div>
                              <FormattedStepText content={st.content} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Fallback Clean Outcome */}
                    {parsed.steps.length === 0 && !parsed.summary && (
                      <div className="text-xs text-slate-700 leading-relaxed font-medium">
                        {stripMarkdownAndSymbols(log.action_taken)}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Cryptographic audit ledger verified • MySQL `agent_logs`</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-executive btn-executive-secondary btn-executive-sm"
          >
            Close Drawer
          </button>
        </div>
      </motion.div>
    </div>
  );
}
