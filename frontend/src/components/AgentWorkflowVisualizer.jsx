import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Cpu,
  Users,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  Zap,
  Activity,
  Laptop,
  UserCheck,
  Package,
  MessageSquare
} from 'lucide-react';
import { sanitizeEnterpriseText } from '../utils/sanitize';

const SPECIALIST_CONFIGS = {
  'IT Support': {
    name: 'IT Agent',
    subTeam: 'Cyber & Systems Engineering',
    color: 'var(--domain-it)',
    bg: 'var(--domain-it-subtle)',
    border: 'var(--primary-border)',
    icon: Laptop
  },
  'HR': {
    name: 'HR Agent',
    subTeam: 'People Operations & Culture',
    color: 'var(--domain-hr)',
    bg: 'var(--domain-hr-subtle)',
    border: 'var(--info-border)',
    icon: UserCheck
  },
  'Procurement': {
    name: 'Procurement Agent',
    subTeam: 'Capital & Supplier Governance',
    color: 'var(--domain-proc)',
    bg: 'var(--domain-proc-subtle)',
    border: 'var(--success-border)',
    icon: Package
  },
  'Helper': {
    name: 'Helper Agent',
    subTeam: 'Enterprise Policy & Guidance',
    color: 'var(--domain-helper)',
    bg: 'var(--domain-helper-subtle)',
    border: 'var(--warning-border)',
    icon: MessageSquare
  }
};

export default function AgentWorkflowVisualizer({
  activeStage = 0,
  isSubmitting = false,
  result = null,
  currentTicket = null
}) {
  // Determine effective status and details
  const ticket = result?.request || currentTicket;
  const workflow = result?.workflow;
  const predictions = result?.predictions || (ticket ? {
    category: ticket.predicted_category,
    priority: ticket.predicted_priority,
    estimated_hours: ticket.estimated_hours,
    is_anomaly: ticket.is_anomaly
  } : null);

  // Single Source of Truth for priority, SLA, and category:
  // Never fall back to Low or default if ticket has explicit priority
  const effectiveCategory = ticket?.predicted_category || ticket?.category || predictions?.category || 'General';
  const effectivePriority = ticket?.predicted_priority || ticket?.priority || predictions?.priority || 'Normal';
  const effectiveSla = ticket?.estimated_hours || predictions?.estimated_hours || 2.0;

  const status = workflow?.current_status || ticket?.status || 'PENDING';
  const specConfig = SPECIALIST_CONFIGS[effectiveCategory] || SPECIALIST_CONFIGS['IT Support'];
  const SpecialistIcon = specConfig.icon;

  // Determine stage completion (1: Intake, 2: Intent/Telemetry, 3: Specialist Agent, 4: Governance Commit)
  const isComplete = !isSubmitting && (Boolean(result) || Boolean(currentTicket));
  const stageNum = isSubmitting ? activeStage : (isComplete ? 4 : 0);

  // Branching outcome in Stage 4
  const isAutoResolved = status === 'RESOLVED';
  const isInFlight = status === 'PROCESSING';
  const isEscalated = status.startsWith('ESCALATED') || status === 'FLAGGED_ANOMALY';

  return (
    <div className="workflow-visualizer-container">
      {/* Visualizer Header */}
      <div className="workflow-header-row">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shadow-xs">
            <Activity size={18} className={isSubmitting ? 'animate-pulse' : ''} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-slate-900 tracking-tight">
                Live Agent Workflow Pipeline
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                Active Multi-Agent Orchestration
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time telemetry, specialist agent execution, and governance commit
            </p>
          </div>
        </div>

        {ticket?.ticket_code && (
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-md border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Ticket Code:</span>
            <span className="font-mono text-xs font-bold text-indigo-600">{ticket.ticket_code}</span>
          </div>
        )}
      </div>

      {/* SVG Animated Connector Path with Traveling Light Beam */}
      <div className="relative mb-3 hidden md:block">
        <svg className="w-full h-3 overflow-visible">
          <line
            x1="12%"
            y1="50%"
            x2="88%"
            y2="50%"
            stroke="var(--border-subtle)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {stageNum > 0 && (
            <motion.line
              x1="12%"
              y1="50%"
              x2={
                stageNum === 1 ? '36%' :
                stageNum === 2 ? '62%' :
                stageNum >= 3 ? '88%' : '12%'
              }
              y2="50%"
              stroke="var(--primary)"
              strokeWidth="3"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.6, ease: 'easeInOut' }}
            />
          )}
        </svg>

        {isSubmitting && (
          <motion.div
            className="absolute top-1/2 -mt-1 w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-[0_0_12px_#4F46E5]"
            animate={{
              left: ['12%', '88%'],
              opacity: [0.2, 1, 0.2]
            }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              ease: 'easeInOut'
            }}
          />
        )}
      </div>

      {/* 4 Pipeline Stage Nodes: Strict responsive 4-column grid preventing Stage 4 clipping */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        {/* Node 1: Intake Gateway */}
        <motion.div
          className={`pipeline-node min-w-0 overflow-hidden ${
            stageNum === 1 ? 'node-active' :
            stageNum > 1 ? 'node-complete' : ''
          }`}
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        >
          <div className="pipeline-node-top">
            <div
              className="pipeline-node-icon shrink-0"
              style={{
                background: stageNum >= 1 ? 'var(--primary-subtle)' : 'var(--bg-subtle)',
                color: stageNum >= 1 ? 'var(--primary)' : 'var(--text-muted)'
              }}
            >
              {stageNum > 1 ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Layers size={18} />}
            </div>
            <div className="pipeline-node-meta min-w-0">
              <span className="pipeline-node-step">Stage 1</span>
              <span className="pipeline-node-title truncate">Intake Gateway</span>
            </div>
          </div>
          <div className="pipeline-node-content min-w-0 overflow-hidden">
            {stageNum >= 1 ? (
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-slate-800 font-semibold truncate">Structured Ingestion</span>
                <span className="text-[11px] text-slate-500 line-clamp-2 break-words">Payload validated & sanitized</span>
              </div>
            ) : (
              <span className="text-slate-400">Awaiting user submission</span>
            )}
          </div>
        </motion.div>

        {/* Node 2: Intent & Telemetry Engine */}
        <motion.div
          className={`pipeline-node min-w-0 overflow-hidden ${
            stageNum === 2 ? 'node-active' :
            stageNum > 2 ? 'node-complete' : ''
          }`}
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        >
          <div className="pipeline-node-top">
            <div
              className="pipeline-node-icon shrink-0"
              style={{
                background: stageNum >= 2 ? 'var(--primary-subtle)' : 'var(--bg-subtle)',
                color: stageNum >= 2 ? 'var(--primary)' : 'var(--text-muted)'
              }}
            >
              {stageNum > 2 ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Cpu size={18} />}
            </div>
            <div className="pipeline-node-meta min-w-0">
              <span className="pipeline-node-step">Stage 2</span>
              <span className="pipeline-node-title truncate">Intent & Telemetry</span>
            </div>
          </div>
          <div className="pipeline-node-content min-w-0 overflow-hidden">
            {(ticket || predictions) ? (
              <div className="flex flex-col gap-1 text-[11px] min-w-0">
                <div className="flex justify-between items-center gap-1">
                  <span className="text-slate-500 font-medium">Domain:</span>
                  <span className="font-bold text-indigo-700 truncate">{effectiveCategory}</span>
                </div>
                <div className="flex justify-between items-center gap-1">
                  <span className="text-slate-500 font-medium">Priority / SLA:</span>
                  <span className={`font-mono font-bold whitespace-nowrap ${
                    effectivePriority === 'High' ? 'text-rose-600' :
                    effectivePriority === 'Medium' ? 'text-amber-600' : 'text-slate-800'
                  }`}>
                    {effectivePriority} • {effectiveSla}h
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-slate-400">Classifying intent & SLA...</span>
            )}
          </div>
        </motion.div>

        {/* Node 3: Specialist Agent Node */}
        <motion.div
          className={`pipeline-node min-w-0 overflow-hidden ${
            stageNum === 3 ? 'node-active' :
            stageNum > 3 ? 'node-complete' : ''
          }`}
          style={{
            borderColor: stageNum >= 3 ? specConfig.border : undefined,
            background: stageNum >= 3 ? specConfig.bg : undefined
          }}
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        >
          <div className="pipeline-node-top">
            <div
              className="pipeline-node-icon shrink-0"
              style={{
                background: stageNum >= 3 ? 'var(--bg-surface)' : 'var(--bg-subtle)',
                color: stageNum >= 3 ? specConfig.color : 'var(--text-muted)'
              }}
            >
              {stageNum > 3 ? (
                <CheckCircle2 size={18} className="text-emerald-600" />
              ) : (
                <SpecialistIcon size={18} />
              )}
            </div>
            <div className="pipeline-node-meta min-w-0">
              <span className="pipeline-node-step">Stage 3</span>
              <span className="pipeline-node-title truncate" style={{ color: stageNum >= 3 ? specConfig.color : undefined }}>
                {stageNum >= 3 ? specConfig.name : 'Specialist Agent'}
              </span>
            </div>
          </div>
          <div className="pipeline-node-content min-w-0 overflow-hidden">
            {stageNum >= 3 ? (
              <div className="flex flex-col gap-1 text-[11px] min-w-0">
                <span className="font-semibold text-slate-800 truncate">{specConfig.subTeam}</span>
                <span className="text-slate-600 line-clamp-3 break-words text-[11px] leading-relaxed">
                  {workflow?.summary_action || 'Executing verified domain runbook...'}
                </span>
              </div>
            ) : (
              <span className="text-slate-400">Routing to domain specialist...</span>
            )}
          </div>
        </motion.div>

        {/* Node 4: Governance & Audit Commit */}
        <motion.div
          className={`pipeline-node min-w-0 overflow-hidden ${
            stageNum === 4 ? (
              isAutoResolved ? 'node-complete' :
              isEscalated ? 'node-escalated' : 'node-active'
            ) : ''
          }`}
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        >
          <div className="pipeline-node-top">
            <div
              className="pipeline-node-icon shrink-0"
              style={{
                background: stageNum === 4 ? (
                  isAutoResolved ? 'var(--success-subtle)' :
                  isEscalated ? 'var(--warning-subtle)' : 'var(--primary-subtle)'
                ) : 'var(--bg-subtle)',
                color: stageNum === 4 ? (
                  isAutoResolved ? 'var(--success)' :
                  isEscalated ? 'var(--warning)' : 'var(--primary)'
                ) : 'var(--text-muted)'
              }}
            >
              {isAutoResolved ? (
                <CheckCircle2 size={18} className="text-emerald-600" />
              ) : isEscalated ? (
                <AlertTriangle size={18} className="text-amber-600" />
              ) : isInFlight ? (
                <Clock size={18} className="text-amber-600 animate-spin" />
              ) : (
                <ShieldCheck size={18} />
              )}
            </div>
            <div className="pipeline-node-meta min-w-0">
              <span className="pipeline-node-step">Stage 4</span>
              <span className="pipeline-node-title truncate">Governance & Audit</span>
            </div>
          </div>
          <div className="pipeline-node-content min-w-0 overflow-hidden">
            {stageNum === 4 ? (
              <div className="flex flex-col gap-1 text-[11px] min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${
                    isAutoResolved ? 'bg-emerald-500' :
                    isEscalated ? 'bg-amber-500' : 'bg-indigo-500 animate-ping'
                  }`} />
                  <span className="font-bold text-slate-800 truncate">
                    {isAutoResolved ? 'Auto-Resolved' :
                     isInFlight ? 'In-Flight Runbook' :
                     isEscalated ? 'Human Desk Escalation' : status}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 line-clamp-3 break-words">
                  Persisted to immutable audit ledger
                </span>
              </div>
            ) : (
              <span className="text-slate-400">Policy verification & commit</span>
            )}
          </div>
        </motion.div>
      </div>

      {/* Real-time Branching Receipt when complete */}
      <AnimatePresence>
        {isComplete && ticket && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between flex-wrap gap-3 bg-slate-50 p-3.5 rounded-lg border"
          >
            <div className="flex items-center gap-3">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                isAutoResolved ? 'bg-emerald-100 text-emerald-700' :
                isEscalated ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
              }`}>
                {isAutoResolved ? <CheckCircle2 size={16} /> : <Activity size={16} />}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {isAutoResolved ? 'Autonomous Resolution Committed' :
                   isEscalated ? 'Routed to Specialist Exception Queue' :
                   'Active Execution Runbook In-Progress'}
                </div>
                <div className="text-[11px] text-slate-500 line-clamp-1 max-w-xl">
                  {ticket.resolution_summary || workflow?.summary_action || sanitizeEnterpriseText(ticket.description)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold font-mono ${
                isAutoResolved ? 'bg-emerald-100 text-emerald-800' :
                isEscalated ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
              }`}>
                {ticket.status}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
