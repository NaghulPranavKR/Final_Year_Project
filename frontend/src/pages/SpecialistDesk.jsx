import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Briefcase,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  User,
  Building,
  ShieldAlert,
  FileText,
  ArrowRight,
  RefreshCw,
  Search,
  Check,
  Zap,
  Layers,
  Cpu,
  Shield,
  MessageSquare,
  Sparkles,
  DollarSign,
  Calendar,
  UserCheck,
  Laptop,
  Package
} from 'lucide-react';
import { requestsAPI, authAPI } from '../services/api';
import { sanitizeEnterpriseText, stripMarkdownAndSymbols } from '../utils/sanitize';

const STATUS_CONFIGS = {
  ESCALATED_TO_HR: { label: 'HR Lead Review', color: 'var(--warning-text, #C2410C)', bg: 'var(--warning-subtle, #FFF7ED)', border: 'var(--warning-border, #FED7AA)' },
  ESCALATED_TO_IT: { label: 'IT Security Gate', color: 'var(--domain-it, #6D28D9)', bg: 'var(--domain-it-subtle, #F5F3FF)', border: 'var(--primary-border, #DDD6FE)' },
  ESCALATED_TO_PROCUREMENT: { label: 'Procurement Overrun', color: 'var(--success-text, #047857)', bg: 'var(--success-subtle, #ECFDF5)', border: 'var(--success-border, #A7F3D0)' },
  FLAGGED_ANOMALY: { label: 'Anomaly Audit', color: '#A855F7', bg: 'rgba(168, 85, 247, 0.16)', border: 'rgba(168, 85, 247, 0.35)' },
  ESCALATED: { label: 'General Escalation', color: 'var(--info-text, #0369A1)', bg: 'var(--info-subtle, #F0F9FF)', border: 'var(--info-border, #BAE6FD)' }
};

const DECISION_TEMPLATES = [
  'Approved after managerial policy exception review.',
  'Discretionary departmental budget reallocation authorized.',
  'Privileged access credentials verified via MFA phone confirmation.',
  'Declined: Request violates enterprise compliance quota limits.',
  'Declined: Requisition value requires executive board approval.'
];

export default function SpecialistDesk({ user, addToast, onEscalatedCountChange }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [reviewerComment, setReviewerComment] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [requesterLiveState, setRequesterLiveState] = useState(null);
  const [stateLoading, setStateLoading] = useState(false);

  const prevCountRef = useRef(0);

  const role = user?.role || 'EMPLOYEE';
  const isAdmin = role === 'ADMIN';

  // Relevant statuses for this desk
  const getRelevantStatuses = () => {
    if (role === 'HR_LEAD') return ['ESCALATED_TO_HR'];
    if (role === 'IT_LEAD') return ['ESCALATED_TO_IT'];
    if (role === 'PROCUREMENT_LEAD') return ['ESCALATED_TO_PROCUREMENT', 'FLAGGED_ANOMALY'];
    return ['ESCALATED_TO_HR', 'ESCALATED_TO_IT', 'ESCALATED_TO_PROCUREMENT', 'FLAGGED_ANOMALY', 'ESCALATED'];
  };

  const fetchDeskData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await requestsAPI.getAll();
      const allReqs = data.requests || [];
      const relevantStatuses = getRelevantStatuses();

      const escalated = allReqs.filter((r) => relevantStatuses.includes(r.status));
      setRequests(escalated);

      if (onEscalatedCountChange) {
        onEscalatedCountChange(escalated.length);
      }

      if (escalated.length > prevCountRef.current && prevCountRef.current > 0) {
        addToast?.('warning', 'New Exception Queued', 'A new exception ticket requires domain authorization.');
      }
      prevCountRef.current = escalated.length;

      // Select first or keep selected
      if (escalated.length > 0) {
        setSelectedId((prev) => (prev && escalated.some((r) => r.id === prev) ? prev : escalated[0].id));
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      console.error('Failed to load specialist desk data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeskData();
    const timer = setInterval(() => fetchDeskData(true), 5000);
    return () => clearInterval(timer);
  }, [user?.role]);

  // Selected request
  const selectedRequest = requests.find((r) => r.id === selectedId) || null;

  // Fetch live state for requester
  useEffect(() => {
    if (!selectedRequest?.user_id) {
      setRequesterLiveState(null);
      return;
    }
    const fetchRequesterState = async () => {
      try {
        setStateLoading(true);
        const data = await authAPI.getState(selectedRequest.user_id);
        setRequesterLiveState(data);
      } catch (err) {
        console.error('Failed to fetch requester state:', err);
      } finally {
        setStateLoading(false);
      }
    };
    fetchRequesterState();
    setReviewerComment('');
  }, [selectedRequest?.id, selectedRequest?.user_id]);

  // Render decision (Approve or Reject)
  const handleDecision = async (decisionStatus) => {
    if (!selectedRequest) return;
    setActionLoading(true);

    const isApprove = decisionStatus === 'RESOLVED';
    const defaultComment = isApprove
      ? `${user?.name || 'Domain Specialist'} reviewed and granted managerial policy override.`
      : `${user?.name || 'Domain Specialist'} reviewed and declined request due to compliance guidelines.`;

    const finalComment = reviewerComment.trim() || defaultComment;

    try {
      await requestsAPI.updateStatus(selectedRequest.id, {
        status: decisionStatus,
        action_taken: finalComment,
        admin_name: user?.name || 'Specialist Lead',
        role: user?.role || 'ADMIN'
      });

      addToast?.(
        isApprove ? 'success' : 'danger',
        isApprove ? 'Request Approved' : 'Request Rejected',
        `${selectedRequest.ticket_code} has been marked ${decisionStatus}.`
      );

      setReviewerComment('');
      await fetchDeskData(true);
    } catch (err) {
      console.error('Decision error:', err);
      addToast?.('danger', 'Action Failed', err.response?.data?.error || 'Failed to update ticket status.');
    } finally {
      setActionLoading(false);
    }
  };

  // Filter requests
  const filteredRequests = requests.filter((r) => {
    if (activeTab === 'HR' && r.status !== 'ESCALATED_TO_HR') return false;
    if (activeTab === 'IT' && r.status !== 'ESCALATED_TO_IT') return false;
    if (activeTab === 'PROCUREMENT' && r.status !== 'ESCALATED_TO_PROCUREMENT') return false;
    if (activeTab === 'ANOMALIES' && r.status !== 'FLAGGED_ANOMALY') return false;

    if (search) {
      const q = search.toLowerCase();
      return (
        r.ticket_code?.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        r.user_name?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const deskTitle =
    role === 'HR_LEAD' ? 'People Operations & Culture Desk' :
    role === 'IT_LEAD' ? 'InfoSec & Access Authority Desk' :
    role === 'PROCUREMENT_LEAD' ? 'Sourcing & Capital Allocation Desk' :
    'Executive Governance & Exception Desk';

  const deskIcon =
    role === 'HR_LEAD' ? UserCheck :
    role === 'IT_LEAD' ? Laptop :
    role === 'PROCUREMENT_LEAD' ? Package :
    Briefcase;
  const DeskIconComponent = deskIcon;

  return (
    <div className="flex flex-col gap-6">
      {/* ── Top Specialist Summary Card ──────────────────── */}
      <div className="card-executive p-6 bg-white">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shadow-xs">
              <DeskIconComponent size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {deskTitle}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 uppercase">
                  Lead Authority
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Authorize departmental policy overrides, quota deficits, and capital budget approvals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5">
              <AlertTriangle size={13} className="text-amber-600" />
              <span>{requests.length} Pending Exception{requests.length === 1 ? '' : 's'}</span>
            </span>
            <button
              type="button"
              onClick={() => fetchDeskData()}
              disabled={loading}
              className="btn-executive btn-executive-secondary btn-executive-sm"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh Desk</span>
            </button>
          </div>
        </div>

        {/* Admin Tabs */}
        {isAdmin && (
          <div className="flex gap-1.5 mt-5 pt-4 border-t border-slate-100 flex-wrap">
            {['ALL', 'HR', 'IT', 'PROCUREMENT', 'ANOMALIES'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`btn-executive btn-executive-xs ${
                  activeTab === tab ? 'btn-executive-primary' : 'btn-executive-ghost'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Main Split-Pane Workspace ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANE (5 cols): Exception Queue */}
        <div className="lg:col-span-5 card-executive flex flex-col">
          <div className="card-executive-header">
            <div className="card-executive-title">
              <Layers size={16} className="text-indigo-600" />
              <span>Exception Queue ({filteredRequests.length})</span>
            </div>
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter queue..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="form-input-executive pl-7 py-1 text-xs w-36"
              />
            </div>
          </div>

          <div className="p-3 flex flex-col gap-2.5 max-h-[700px] overflow-y-auto">
            {loading && requests.length === 0 ? (
              <div className="p-10 text-center text-slate-400 flex flex-col items-center gap-2">
                <div className="w-5 h-5 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                <span className="text-xs">Checking live exception queue...</span>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-2">
                <CheckCircle2 size={36} className="text-emerald-500" />
                <span className="text-sm font-bold text-slate-800">Queue Cleared</span>
                <span className="text-xs text-slate-500">No pending exceptions require clearance in this desk.</span>
              </div>
            ) : (
              filteredRequests.map((req) => {
                const isSelected = req.id === selectedId;
                const statusMeta = STATUS_CONFIGS[req.status] || {
                  label: req.status,
                  color: '#64748B',
                  bg: '#F1F5F9',
                  border: '#CBD5E1'
                };
                const isHigh = req.predicted_priority === 'High' || req.is_anomaly;

                return (
                  <motion.div
                    key={req.id}
                    onClick={() => setSelectedId(req.id)}
                    whileHover={{ y: -1 }}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex gap-3 items-start ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-300 shadow-xs ring-1 ring-indigo-200'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                    }`}
                  >
                    <div
                      className={`w-1.5 self-stretch rounded-full shrink-0 ${
                        isHigh ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-xs font-extrabold text-indigo-700">
                          {req.ticket_code}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(req.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-slate-900 truncate mb-1.5">
                        {req.description}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold"
                          style={{
                            background: statusMeta.bg,
                            color: statusMeta.color,
                            border: `1px solid ${statusMeta.border}`
                          }}
                        >
                          {statusMeta.label}
                        </span>

                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <User size={11} />
                          {req.user_name || 'Requester'}
                        </span>

                        {req.amount > 0 && (
                          <span className="text-[11px] font-mono font-bold text-slate-900 ml-auto">
                            ₹{Number(req.amount).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANE (7 cols): Decision & Policy Inspector */}
        <div className="lg:col-span-7 card-executive flex flex-col">
          <div className="card-executive-header">
            <div className="card-executive-title">
              <Shield size={16} className="text-indigo-600" />
              <span>Decision & Policy Governance Inspector</span>
            </div>
            {selectedRequest && (
              <span className="font-mono text-xs text-slate-500">
                Ticket ID: #{selectedRequest.id}
              </span>
            )}
          </div>

          <div className="card-executive-body flex flex-col gap-5">
            {!selectedRequest ? (
              <div className="p-16 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                <FileText size={40} className="text-slate-300" />
                <span className="text-sm font-bold text-slate-700">No Exception Selected</span>
                <span className="text-xs text-slate-500">
                  Select an exception item from the queue on the left to inspect diagnostic findings and render a decision.
                </span>
              </div>
            ) : (
              <>
                {/* 1. Request Overview Header */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-start justify-between flex-wrap gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-indigo-700">
                        {selectedRequest.ticket_code}
                      </span>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                        style={{
                          background: STATUS_CONFIGS[selectedRequest.status]?.bg || '#F1F5F9',
                          color: STATUS_CONFIGS[selectedRequest.status]?.color || '#475569',
                          border: `1px solid ${STATUS_CONFIGS[selectedRequest.status]?.border || '#E2E8F0'}`
                        }}
                      >
                        {STATUS_CONFIGS[selectedRequest.status]?.label || selectedRequest.status}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      Ingested: {new Date(selectedRequest.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>

                  <p className="text-xs text-slate-800 font-semibold leading-relaxed m-0">
                    "{sanitizeEnterpriseText(selectedRequest.description)}"
                  </p>
                </div>

                {/* 2. Employee Profile & Live Quota Impact Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Requester Profile */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                      Requester Profile
                    </span>
                    <div className="text-xs font-extrabold text-slate-900">
                      {selectedRequest.user_name || 'Rahul Sharma'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {selectedRequest.user_email || 'employee@company.com'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1 font-semibold">
                      <Building size={11} />
                      {selectedRequest.user_department || 'Engineering'}
                    </div>
                  </div>

                  {/* Live Leave Balance Impact */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                      Live Leave Ledger
                    </span>
                    <div className={`text-xl font-black font-mono ${(requesterLiveState?.leave_balance || 0) < 3 ? 'text-rose-600' : 'text-slate-900'}`}>
                      {stateLoading ? '...' : `${requesterLiveState?.leave_balance ?? selectedRequest.leave_balance ?? 12}d`}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Accrued MySQL quota balance
                    </div>
                  </div>

                  {/* Live Department Budget Impact */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                      Dept OPEX Budget
                    </span>
                    <div className={`text-xl font-black font-mono ${(requesterLiveState?.opex_budget || 0) < Number(selectedRequest.amount || 0) ? 'text-rose-600' : 'text-slate-900'}`}>
                      {stateLoading ? '...' : `₹${Number(requesterLiveState?.opex_budget || 300000).toLocaleString('en-IN')}`}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Declared: <strong>₹{Number(selectedRequest.amount || 0).toLocaleString('en-IN')}</strong>
                    </div>
                  </div>
                </div>

                {/* 3. Automated Diagnostic Audit Trail */}
                <div>
                  <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-2">
                    Automated Diagnostic Trail & Escalation Triggers
                  </span>

                  <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                    {(selectedRequest.agent_logs || []).length === 0 ? (
                      <div className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-lg">
                        Pending diagnostic synthesis.
                      </div>
                    ) : (
                      selectedRequest.agent_logs.map((log, idx) => (
                        <div
                          key={log.id || idx}
                          className="p-3 rounded-lg bg-slate-50 border border-slate-200 border-l-4 border-l-indigo-600 text-xs"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-slate-900">{log.agent_name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(log.processed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-slate-700 leading-relaxed font-medium m-0">
                            {stripMarkdownAndSymbols(log.action_taken)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 4. Specialist Reviewer Decision Box */}
                <div className="pt-4 border-t border-slate-200 flex flex-col gap-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <MessageSquare size={13} className="text-indigo-600" />
                    <span>Specialist Reviewer Comments & Audit Justification</span>
                  </div>

                  {/* Decision Templates */}
                  <div className="flex gap-1.5 flex-wrap">
                    {DECISION_TEMPLATES.map((tmpl, tIdx) => (
                      <button
                        key={tIdx}
                        type="button"
                        onClick={() => setReviewerComment(tmpl)}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] text-slate-700 font-medium transition-colors cursor-pointer"
                      >
                        {tmpl.slice(0, 38)}…
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Enter approval conditions, budget override authorization, or reason for rejection..."
                    value={reviewerComment}
                    onChange={(e) => setReviewerComment(e.target.value)}
                    className="form-textarea-executive text-xs"
                  />

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDecision('REJECTED')}
                      disabled={actionLoading}
                      className="btn-executive btn-executive-danger btn-executive-md"
                    >
                      {actionLoading ? (
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      ) : (
                        <XCircle size={15} />
                      )}
                      <span>Decline Request</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDecision('RESOLVED')}
                      disabled={actionLoading}
                      className="btn-executive btn-executive-success btn-executive-md"
                    >
                      {actionLoading ? (
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      ) : (
                        <CheckCircle2 size={15} />
                      )}
                      <span>Approve & Authorize Override</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
