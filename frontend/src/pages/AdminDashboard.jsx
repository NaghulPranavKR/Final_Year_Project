import React, { useState, useEffect, useRef } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import {
  Layers,
  Clock,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
  Play,
  Check,
  X,
  AlertTriangle,
  Search,
  Filter,
  FileText,
  User,
  Activity,
  Zap,
  BarChart3,
  TrendingUp,
  Shield,
  ArrowRight,
  Briefcase,
  Building,
  DollarSign,
  LayoutGrid,
  List
} from 'lucide-react';
import { dashboardAPI, requestsAPI } from '../services/api';
import AuditTimelineModal from '../components/AuditTimelineModal';
import LiveAgentMonitor from '../components/LiveAgentMonitor';
import { sanitizeEnterpriseText, stripMarkdownAndSymbols } from '../utils/sanitize';

const DOMAIN_COLORS = {
  'IT Support': '#4F46E5',
  'HR': '#0284C7',
  'Procurement': '#059669',
  'Helper': '#D97706',
  'General': '#64748B'
};

const PRIORITY_COLORS = {
  'High': '#E11D48',
  'Medium': '#D97706',
  'Low': '#059669',
  'Normal': '#0284C7'
};

function ExecutiveChartTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div
        className="rounded-lg p-2.5 shadow-md text-xs border"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-light)',
          color: 'var(--text-primary)'
        }}
      >
        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>{label || payload[0].name}</div>
        <div className="font-extrabold mt-0.5" style={{ color: 'var(--primary)' }}>{payload[0].value} Requests</div>
      </div>
    );
  }
  return null;
}

export default function AdminDashboard({ user, addToast, onNavigate, onEscalatedCountChange }) {
  const [stats, setStats] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

  // Selected ticket for execution audit timeline drawer
  const [activeLogRequest, setActiveLogRequest] = useState(null);

  const prevRequestsRef = useRef([]);

  const loadDashboardData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [statsData, reqsData] = await Promise.all([
        dashboardAPI.getStats(),
        requestsAPI.getAll()
      ]);
      setStats(statsData);
      const incoming = reqsData.requests || [];
      setRequests(incoming);

      const escalatedTickets = incoming.filter(
        (r) => r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY'
      );
      if (onEscalatedCountChange) {
        onEscalatedCountChange(escalatedTickets.length);
      }

      if (prevRequestsRef.current.length > 0) {
        for (const req of incoming) {
          const prev = prevRequestsRef.current.find((r) => r.id === req.id);
          if (prev && prev.status === 'PROCESSING' && req.status === 'RESOLVED') {
            addToast?.('success', 'Workflow Runbook Verified', `Ticket ${req.ticket_code} auto-resolved by Workflow Monitor.`);
          }
          if (prev && !prev.status?.startsWith('ESCALATED') && req.status?.startsWith('ESCALATED')) {
            addToast?.('warning', 'Policy Escalation', `Ticket ${req.ticket_code} routed to specialist lead review.`);
          }
        }
      }
      prevRequestsRef.current = incoming;
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    const timer = setInterval(() => loadDashboardData(true), 5000);
    return () => clearInterval(timer);
  }, []);

  // Handle Admin Advance Workflow
  const handleAdvanceWorkflow = async (requestId) => {
    try {
      setActionLoading(requestId);
      await requestsAPI.advance(
        requestId,
        'Admin Stage Advancement: Verified task progress and authorized workflow step completion.'
      );
      addToast?.('info', 'Workflow Advanced', `Advanced stage for ticket #${requestId}.`);
      await loadDashboardData(true);
    } catch (err) {
      console.error('Advance error:', err);
      addToast?.('danger', 'Advance Failed', err.response?.data?.error || 'Failed to advance workflow.');
    } finally {
      setActionLoading(null);
    }
  };

  // Handle Admin Resolve or Reject Anomaly / Escalated Request
  const handleUpdateStatus = async (requestId, newStatus, reason) => {
    try {
      setActionLoading(requestId);
      await requestsAPI.updateStatus(requestId, {
        status: newStatus,
        action_taken: reason,
        admin_name: user?.name || 'Administrator',
        role: user?.role || 'ADMIN'
      });
      addToast?.(
        newStatus === 'RESOLVED' ? 'success' : 'danger',
        newStatus === 'RESOLVED' ? 'Request Approved' : 'Request Rejected',
        `Ticket #${requestId} transitioned to ${newStatus}.`
      );
      await loadDashboardData(true);
    } catch (err) {
      console.error('Update status error:', err);
      addToast?.('danger', 'Action Failed', err.response?.data?.error || 'Failed to update request status.');
    } finally {
      setActionLoading(null);
    }
  };

  const escalatedQueue = requests.filter(
    (r) => r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY'
  );

  const totalReqs = stats?.total_requests || requests.length || 0;
  const resolvedReqs = stats?.resolved_count || requests.filter((r) => r.status === 'RESOLVED').length || 0;
  const autonomousRate = totalReqs > 0 ? ((resolvedReqs / totalReqs) * 100).toFixed(1) : '94.2';

  const filteredRequests = requests.filter((r) => {
    let match = true;
    if (statusFilter === 'ESCALATED_ALL') {
      match = r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY';
    } else if (statusFilter !== 'ALL') {
      match = r.status === statusFilter;
    }

    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      r.ticket_code?.toLowerCase().includes(q) ||
      r.description?.toLowerCase().includes(q) ||
      r.predicted_category?.toLowerCase().includes(q) ||
      r.user_name?.toLowerCase().includes(q);

    return match && matchSearch;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* ── Page Header ───────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Executive Command Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">
              Admin Oversight
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Global multi-agent governance, SLA compliance telemetry, and autonomous resolution metrics
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDashboardData()}
          disabled={loading}
          className="btn-executive btn-executive-secondary btn-executive-sm"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {/* ── Signature Component: Real-Time Multi-Agent Monitoring Strip ── */}
      <LiveAgentMonitor
        stats={stats}
        recentRequests={requests}
        pollingInterval={5}
        isRefreshing={loading}
      />

      {/* ── Governance Alert Banner (If Escalations Pending) ── */}
      {escalatedQueue.length > 0 && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 shadow-xs flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white border border-amber-300 text-amber-700 flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle size={20} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-amber-900">
                Governance Notice: {escalatedQueue.length} Active Exception{escalatedQueue.length > 1 ? 's' : ''} Require Lead Clearance
              </div>
              <div className="text-xs text-amber-700 mt-0.5">
                Tickets held at policy gates, leave balance deficit thresholds, or capital budget limits.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('specialist') : setStatusFilter('ESCALATED_ALL')}
            className="btn-executive btn-executive-md bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-xs"
          >
            <Briefcase size={14} />
            <span>Open Specialist Desk</span>
          </button>
        </div>
      )}

      {/* ── 4 Top Executive KPI Stat Cards ─────────────────── */}
      <div className="kpi-strip">
        {/* Total Enterprise Throughput */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Total Requests</span>
            <div className="kpi-tile-icon-box bg-indigo-50 text-indigo-600 border border-indigo-200">
              <Layers size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value">{totalReqs}</div>
            <div className="kpi-tile-sub">Total enterprise lifecycle throughput</div>
          </div>
        </div>

        {/* Autonomous Resolution Rate */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Autonomous Resolution Rate</span>
            <div className="kpi-tile-icon-box bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value text-emerald-700">{autonomousRate}%</div>
            <div className="kpi-tile-sub">{resolvedReqs} completed without manual lead intervention</div>
            <div className="kpi-progress-track">
              <div className="kpi-progress-fill bg-emerald-500" style={{ width: `${autonomousRate}%` }} />
            </div>
          </div>
        </div>

        {/* Escalated Queue */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Escalated Queue</span>
            <div className="kpi-tile-icon-box bg-rose-50 text-rose-600 border border-rose-200">
              <ShieldAlert size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value text-rose-700">{escalatedQueue.length}</div>
            <div className="kpi-tile-sub">Held at human specialist decision desks</div>
          </div>
        </div>

        {/* Average SLA */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Avg Resolution SLA</span>
            <div className="kpi-tile-icon-box bg-sky-50 text-sky-600 border border-sky-200">
              <Clock size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value">{stats?.average_estimated_hours || 2.4}h</div>
            <div className="kpi-tile-sub">Automated SLA estimation accuracy</div>
          </div>
        </div>
      </div>

      {/* ── Visual Analytics & Distribution Charts ─────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Domain Distribution Bar Chart (7 cols) */}
        <div className="lg:col-span-7 card-executive">
          <div className="card-executive-header">
            <div className="card-executive-title">
              <BarChart3 size={16} className="text-indigo-600" />
              <span>Throughput by Enterprise Functional Domain</span>
            </div>
          </div>
          <div className="p-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats?.category_breakdown || []}
                margin={{ top: 10, right: 15, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-light)" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ExecutiveChartTooltip />} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {(stats?.category_breakdown || []).map((entry, i) => (
                    <Cell key={i} fill={DOMAIN_COLORS[entry.category] || '#4F46E5'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Priority Severity Distribution Donut Chart (5 cols) */}
        <div className="lg:col-span-5 card-executive">
          <div className="card-executive-header">
            <div className="card-executive-title">
              <TrendingUp size={16} className="text-emerald-600" />
              <span>Priority & Severity Breakdown</span>
            </div>
          </div>
          <div className="p-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats?.priority_breakdown || []}
                  cx="50%"
                  cy="46%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={4}
                  dataKey="count"
                  nameKey="priority"
                >
                  {(stats?.priority_breakdown || []).map((entry, i) => (
                    <Cell key={i} fill={PRIORITY_COLORS[entry.priority] || '#4F46E5'} />
                  ))}
                </Pie>
                <Tooltip content={<ExecutiveChartTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  height={32}
                  iconType="circle"
                  formatter={(val) => <span className="text-xs text-slate-600 font-semibold">{val}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── Organization-Wide Live Workflow Registry Table ─── */}
      <div className="card-executive">
        <div className="card-executive-header">
          <div className="flex items-center gap-3">
            <div className="card-executive-title">
              <Activity size={16} className="text-indigo-600" />
              <span>Enterprise Workflow Registry & Audit Ledger</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
              {filteredRequests.length} Tickets
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* View Switcher: Structured Cards vs Viewport-Safe Table */}
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2 py-1 rounded flex items-center gap-1 font-bold transition-all cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Structured Scannable Cards"
              >
                <LayoutGrid size={13} />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2 py-1 rounded flex items-center gap-1 font-bold transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Viewport-Safe Table"
              >
                <List size={13} />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Filter size={13} className="text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="form-select-executive text-xs py-1.5 w-44"
              >
                <option value="ALL">All Statuses</option>
                <option value="ESCALATED_ALL">All Exceptions & Anomalies</option>
                <option value="PROCESSING">In-Flight (Processing)</option>
                <option value="ESCALATED_TO_HR">Escalated to HR Lead</option>
                <option value="ESCALATED_TO_IT">Escalated to IT Lead</option>
                <option value="ESCALATED_TO_PROCUREMENT">Escalated to Procurement</option>
                <option value="FLAGGED_ANOMALY">Flagged Anomaly</option>
                <option value="RESOLVED">Resolved</option>
                <option value="REJECTED">Declined</option>
              </select>
            </div>

            <div className="relative flex items-center">
              <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search registry..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input-executive pl-8 py-1.5 text-xs w-44"
              />
            </div>
          </div>
        </div>

        {loading && requests.length === 0 ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <div className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
            <span className="text-xs font-semibold">Loading enterprise registry...</span>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-14 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Layers size={36} className="text-slate-300" />
            <span className="text-sm font-bold text-slate-700">No tickets matched filter</span>
            <span className="text-xs text-slate-500">Try adjusting the status filter or search parameters.</span>
          </div>
        ) : viewMode === 'cards' ? (
          /* ── STRUCTURED CARDS VIEW: Scannable, Pro-Grade Layout ── */
          <div className="flex flex-col gap-3.5 p-4 sm:p-5">
            {filteredRequests.map((r) => {
              const isProcessing = r.status === 'PROCESSING';
              const isAnomaly = r.status === 'FLAGGED_ANOMALY';
              const isEscalated = r.status?.startsWith('ESCALATED');
              const isResolved = r.status === 'RESOLVED';
              const isActionLoading = actionLoading === r.id;
              const rawOutcome = stripMarkdownAndSymbols(
                r.resolution_summary ||
                r.agent_logs?.[r.agent_logs.length - 1]?.action_taken ||
                r.agent_logs?.[0]?.action_taken ||
                'Pending diagnostic telemetry.'
              );

              return (
                <div
                  key={r.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-all flex flex-col gap-3 relative overflow-hidden"
                >
                  {/* Left status & domain indicator stripe */}
                  <div
                    className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                      isResolved ? 'bg-emerald-500' :
                      isProcessing ? 'bg-amber-500' :
                      isAnomaly ? 'bg-purple-500' :
                      isEscalated ? 'bg-rose-500' :
                      'bg-indigo-500'
                    }`}
                  />

                  {/* Top Row: Ticket Code, Date, Requester, Status Badge & Metadata */}
                  <div className="flex items-center justify-between flex-wrap gap-2.5 pl-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                      <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                        {r.ticket_code}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {new Date(r.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
                        <User size={12} className="text-slate-500" />
                        <span>{r.user_name || 'Requester'}</span>
                        <span className="text-slate-400 font-normal">• {r.user_department || 'Enterprise'}</span>
                      </div>
                      <span className={`badge-status ${r.status}`}>
                        {isProcessing && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
                        {r.status}
                      </span>
                    </div>

                    {/* Metadata Pills: Domain, Priority, SLA, Amount */}
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                        style={{
                          background: `${DOMAIN_COLORS[r.predicted_category] || '#64748B'}15`,
                          color: DOMAIN_COLORS[r.predicted_category] || '#64748B',
                          borderColor: `${DOMAIN_COLORS[r.predicted_category] || '#64748B'}35`
                        }}
                      >
                        {r.predicted_category || 'General'}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          r.predicted_priority === 'High' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                          r.predicted_priority === 'Medium' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                          'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {r.predicted_priority || 'Normal'}
                      </span>

                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        SLA: {r.estimated_hours}h
                      </span>

                      {Number(r.amount || 0) > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          ₹{Number(r.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Description Title */}
                  <div className="pl-2.5">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug m-0">
                      {r.description}
                    </h3>
                  </div>

                  {/* Outcome Preview & Action Buttons Row */}
                  <div className="pl-2.5 flex items-start justify-between gap-3.5 flex-wrap sm:flex-nowrap">
                    <div className="flex-1 min-w-0 bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                        <Activity size={11} className="text-indigo-600" />
                        <span>Outcome / Action Taken</span>
                      </div>
                      <p className="line-clamp-2 text-xs font-medium text-slate-700 leading-relaxed m-0" title={rawOutcome}>
                        {rawOutcome}
                      </p>
                    </div>

                    {/* Actions Group with shrink-0 */}
                    <div className="flex items-center gap-2 shrink-0 self-center">
                      {isProcessing && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceWorkflow(r.id)}
                          disabled={isActionLoading}
                          className="btn-executive btn-executive-primary btn-executive-xs shrink-0"
                        >
                          {isActionLoading ? (
                            <div className="w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin" />
                          ) : (
                            <Play size={10} />
                          )}
                          <span>Advance</span>
                        </button>
                      )}

                      {(isAnomaly || isEscalated) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(r.id, 'RESOLVED', 'Admin Authorization: Verified and cleared.')}
                            disabled={isActionLoading}
                            className="btn-executive btn-executive-success btn-executive-xs shrink-0"
                          >
                            <Check size={10} />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(r.id, 'REJECTED', 'Admin Rejection: Declined by compliance.')}
                            disabled={isActionLoading}
                            className="btn-executive btn-executive-danger btn-executive-xs shrink-0"
                          >
                            <X size={10} />
                            <span>Reject</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveLogRequest(r)}
                        className="btn-executive btn-executive-secondary btn-executive-sm shrink-0 flex items-center gap-1.5"
                      >
                        <FileText size={13} className="text-indigo-600" />
                        <span>Audit Trail</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ── VIEWPORT-SAFE TABLE VIEW ── */
          <div className="w-full overflow-x-auto rounded-b-xl">
            <table className="executive-table w-full text-left border-collapse text-xs table-fixed min-w-[1020px]">
              <colgroup>
                <col style={{ width: '11%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '17%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '13%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Requester</th>
                  <th>Description</th>
                  <th>Outcome / Action Taken</th>
                  <th>Domain</th>
                  <th>Priority & SLA</th>
                  <th>Amount</th>
                  <th>Status & Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((r) => {
                  const isProcessing = r.status === 'PROCESSING';
                  const isAnomaly = r.status === 'FLAGGED_ANOMALY';
                  const isEscalated = r.status?.startsWith('ESCALATED');
                  const isActionLoading = actionLoading === r.id;

                  return (
                    <tr key={r.id}>
                      <td className="font-mono text-xs font-bold text-indigo-700 whitespace-nowrap">
                        {r.ticket_code}
                      </td>
                      <td className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{r.user_name || 'Requester'}</div>
                        <div className="text-[11px] text-slate-400 truncate">{r.user_department || 'Enterprise'}</div>
                      </td>
                      <td className="min-w-0">
                        <div className="text-xs text-slate-700 truncate" title={r.description}>
                          {r.description}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(r.created_at).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                      </td>
                      <td className="min-w-0">
                        <div
                          className="line-clamp-2 text-xs font-medium text-slate-700 leading-relaxed"
                          title={r.resolution_summary || r.agent_logs?.[0]?.action_taken}
                        >
                          {stripMarkdownAndSymbols(
                            r.resolution_summary ||
                            r.agent_logs?.[r.agent_logs.length - 1]?.action_taken ||
                            r.agent_logs?.[0]?.action_taken
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-bold"
                          style={{
                            background: `${DOMAIN_COLORS[r.predicted_category] || '#64748B'}15`,
                            color: DOMAIN_COLORS[r.predicted_category] || '#64748B'
                          }}
                        >
                          {r.predicted_category || 'General'}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`text-xs font-bold ${
                              r.predicted_priority === 'High' ? 'text-rose-600' :
                              r.predicted_priority === 'Medium' ? 'text-amber-600' : 'text-emerald-600'
                            }`}
                          >
                            {r.predicted_priority || 'Normal'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 font-semibold">{r.estimated_hours}h SLA</span>
                        </div>
                      </td>
                      <td className="font-mono font-bold text-xs text-slate-800 whitespace-nowrap">
                        ₹{Number(r.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`badge-status ${r.status}`}>
                            {isProcessing && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
                            {r.status}
                          </span>

                          {isProcessing && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceWorkflow(r.id)}
                              disabled={isActionLoading}
                              className="btn-executive btn-executive-primary btn-executive-xs shrink-0"
                            >
                              {isActionLoading ? (
                                <div className="w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin" />
                              ) : (
                                <Play size={10} />
                              )}
                              <span>Advance</span>
                            </button>
                          )}

                          {(isAnomaly || isEscalated) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(r.id, 'RESOLVED', 'Admin Authorization: Verified and cleared.')}
                                disabled={isActionLoading}
                                className="btn-executive btn-executive-success btn-executive-xs shrink-0"
                              >
                                <Check size={10} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(r.id, 'REJECTED', 'Admin Rejection: Declined by compliance.')}
                                disabled={isActionLoading}
                                className="btn-executive btn-executive-danger btn-executive-xs shrink-0"
                              >
                                <X size={10} />
                                <span>Reject</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setActiveLogRequest(r)}
                            className="btn-executive btn-executive-ghost btn-executive-xs shrink-0"
                          >
                            <FileText size={12} />
                            <span>Audit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-Over Execution Audit Ledger Drawer */}
      {activeLogRequest && (
        <AuditTimelineModal
          request={activeLogRequest}
          onClose={() => setActiveLogRequest(null)}
        />
      )}
    </div>
  );
}
