import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Cpu,
  Layers,
  Laptop,
  UserCheck,
  Package,
  MessageSquare,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  TrendingUp,
  Zap
} from 'lucide-react';
import { sanitizeEnterpriseText } from '../utils/sanitize';

const ENTERPRISE_MODULES = [
  { id: 'orchestrator', name: 'Central Orchestrator', role: 'Triage & Route', icon: Layers, status: 'Active' },
  { id: 'hr-agent', name: 'HR Agent', role: 'Leave & Attendance', icon: UserCheck, status: 'Active' },
  { id: 'it-agent', name: 'IT Agent', role: 'Security & Access', icon: Laptop, status: 'Active' },
  { id: 'proc-agent', name: 'Procurement Agent', role: 'Capex & Budget', icon: Package, status: 'Active' },
  { id: 'helper-agent', name: 'Helper Agent', role: 'Enterprise Knowledge', icon: MessageSquare, status: 'Active' },
  { id: 'workflow-mon', name: 'Workflow Monitor', role: 'SLA & Auto-Fulfill', icon: Cpu, status: 'Active' }
];

export default function LiveAgentMonitor({
  stats = null,
  recentRequests = [],
  pollingInterval = 5,
  isRefreshing = false
}) {
  const [pulseCount, setPulseCount] = useState(0);
  const [tickerIndex, setTickerIndex] = useState(0);

  // Heartbeat pulse simulation
  useEffect(() => {
    const interval = setInterval(() => {
      setPulseCount((prev) => (prev + 1) % 1000);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Live activity ticker cycle
  const displayActivities = recentRequests.length > 0
    ? recentRequests.slice(0, 5)
    : [
        { ticket_code: 'REQ-2026-9021', description: 'Annual casual leave request verified', status: 'RESOLVED' },
        { ticket_code: 'REQ-2026-8842', description: 'Engineering workstation hardware docking upgrade', status: 'PROCESSING' },
        { ticket_code: 'REQ-2026-7731', description: 'Requisition exceeding departmental auto-approval threshold', status: 'ESCALATED_TO_PROCUREMENT' }
      ];

  useEffect(() => {
    if (displayActivities.length <= 1) return;
    const ticker = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % displayActivities.length);
    }, 4500);
    return () => clearInterval(ticker);
  }, [displayActivities.length]);

  const inFlightCount = stats?.processing_count ?? recentRequests.filter(r => r.status === 'PROCESSING').length;
  const escalatedCount = stats?.escalated_count ?? recentRequests.filter(r => r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY').length;
  const resolvedCount = stats?.resolved_count ?? recentRequests.filter(r => r.status === 'RESOLVED').length;

  const currentItem = displayActivities[tickerIndex] || displayActivities[0];

  return (
    <div className="agent-monitor-strip">
      {/* Left: Active Enterprise Modules Heartbeat Grid */}
      <div className="flex flex-col gap-2 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Activity size={13} className="text-indigo-600" />
            Autonomous Multi-Agent Mesh
          </span>
          <span className="text-[10px] font-semibold text-slate-400">
            • 6 Modules Online
          </span>
        </div>

        <div className="monitor-agents-row">
          {ENTERPRISE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.id}
                className="agent-heartbeat-pill group"
                title={`${mod.name} (${mod.role}) — Status: ${mod.status}`}
              >
                <div className="heartbeat-dot text-emerald-500">
                  <div className="heartbeat-ping" />
                  <div className="heartbeat-core" />
                </div>
                <Icon size={13} className="text-slate-500 group-hover:text-indigo-600 transition-colors" />
                <span className="text-slate-700 font-semibold text-[11px]">{mod.name.replace(' Agent', '')}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Middle: Queue Counts Strip */}
      <div className="flex items-center gap-3">
        {/* In-Flight Processing */}
        <div className="queue-counter-tag bg-amber-50 text-amber-800 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          <span className="text-slate-600 font-medium text-[11px]">In-Flight:</span>
          <span className="font-mono font-extrabold text-xs">{inFlightCount}</span>
        </div>

        {/* Escalated Queue */}
        <div className="queue-counter-tag bg-rose-50 text-rose-800 border border-rose-200">
          <AlertTriangle size={12} className="text-rose-600" />
          <span className="text-slate-600 font-medium text-[11px]">Escalated:</span>
          <span className="font-mono font-extrabold text-xs">{escalatedCount}</span>
        </div>

        {/* Auto-Resolved */}
        <div className="queue-counter-tag bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 size={12} className="text-emerald-600" />
          <span className="text-slate-600 font-medium text-[11px]">Resolved:</span>
          <span className="font-mono font-extrabold text-xs">{resolvedCount}</span>
        </div>

        {/* Polling Indicator */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200">
          <RefreshCw size={11} className={isRefreshing ? 'animate-spin text-indigo-600' : 'text-slate-400'} />
          <span className="font-mono">{pollingInterval}s</span>
        </div>
      </div>

      {/* Right: Live Activity Ticker */}
      <div className="hidden lg:flex items-center gap-2 pl-4 border-l border-slate-200 max-w-sm">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex-shrink-0">
          Live Feed:
        </span>
        <AnimatePresence mode="wait">
          {currentItem && (
            <motion.div
              key={currentItem.ticket_code || tickerIndex}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-2 overflow-hidden text-xs"
            >
              <span className="font-mono font-bold text-indigo-600 text-[11px] flex-shrink-0">
                {currentItem.ticket_code}
              </span>
              <span className="text-slate-600 truncate text-[11px] max-w-[170px]" title={currentItem.description}>
                {sanitizeEnterpriseText(currentItem.description)}
              </span>
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold font-mono flex-shrink-0 ${
                currentItem.status === 'RESOLVED' ? 'bg-emerald-100 text-emerald-800' :
                currentItem.status === 'PROCESSING' ? 'bg-amber-100 text-amber-800' :
                'bg-rose-100 text-rose-800'
              }`}>
                {currentItem.status?.replace('ESCALATED_TO_', 'TO_') || 'IN_FLIGHT'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
