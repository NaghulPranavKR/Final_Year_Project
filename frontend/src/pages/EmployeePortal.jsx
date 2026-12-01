import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  FileText,
  Zap,
  Clock,
  Shield,
  HelpCircle,
  ArrowUpRight,
  Users,
  X,
  ChevronDown,
  AlertCircle,
  Package,
  ArrowRight,
  Check,
  Sparkles,
  Copy,
  Calendar,
  Building,
  DollarSign,
  Laptop,
  UserCheck,
  Bot,
  MessageSquare,
  RotateCcw,
  SlidersHorizontal,
  LayoutGrid,
  List
} from 'lucide-react';
import { requestsAPI } from '../services/api';
import { sanitizeEnterpriseText, stripMarkdownAndSymbols } from '../utils/sanitize';
import AgentWorkflowVisualizer from '../components/AgentWorkflowVisualizer';
import AuditTimelineModal from '../components/AuditTimelineModal';
import StructuredResponse from '../components/StructuredResponse';

/* ── Smart Example Prompt Pills ────────────────────────── */
const PROMPT_PILLS = [
  {
    id: 'it-dock',
    label: 'IT Hardware & Displays',
    prompt: 'Need dual external 4K monitor setup and laptop docking station for engineering workstation',
    amount: 0
  },
  {
    id: 'hr-leave',
    label: 'HR Casual Leave',
    prompt: 'Applying for 2 days of casual leave for personal reasons starting tomorrow',
    amount: 0
  },
  {
    id: 'proc-po',
    label: 'Procurement Capex PO',
    prompt: 'Requisition for 15 ergonomic wireless keyboards and laptop docks for team',
    amount: 45000
  },
  {
    id: 'sec-vpn',
    label: 'Cloud Infrastructure Access',
    prompt: 'Requesting staging cluster database credentials and VPN tunnel configuration for deployment testing',
    amount: 0
  }
];

const STATUS_PROGRESS = {
  PENDING: 15,
  PROCESSING: 60,
  RESOLVED: 100,
  REJECTED: 100,
  FLAGGED_ANOMALY: 75,
  ESCALATED: 65,
  ESCALATED_TO_HR: 65,
  ESCALATED_TO_IT: 65,
  ESCALATED_TO_PROCUREMENT: 65
};

const CATEGORY_STYLES = {
  'IT Support': { bg: '#EEF2FF', color: '#4F46E5', border: '#C7D2FE' },
  'HR': { bg: '#F0F9FF', color: '#0284C7', border: '#BAE6FD' },
  'Procurement': { bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' },
  'Helper': { bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' },
  'General': { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' }
};

/* ── Clean Formatted Markdown Component ───────────────── */
function FormattedMessageContent({ text }) {
  if (!text) return null;
  const sanitized = sanitizeEnterpriseText(text);
  const lines = sanitized.split('\n');

  return (
    <div className="flex flex-col gap-1.5 text-xs text-slate-800 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        // Headings (##, ###)
        if (/^#{1,4}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
          return (
            <div key={idx} className="font-extrabold text-sm text-slate-900 mt-2 mb-0.5">
              {headingText}
            </div>
          );
        }

        // Bullets
        const isBullet = trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ');
        const cleanLine = isBullet ? trimmed.replace(/^[•\-\*]\s*/, '') : trimmed;

        // Bold formatting
        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
        const rendered = parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={pIdx} className="font-bold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return part;
        });

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-indigo-600 font-black">•</span>
              <span className="flex-1">{rendered}</span>
            </div>
          );
        }

        return <div key={idx}>{rendered}</div>;
      })}
    </div>
  );
}

/* ── AI Helpdesk Assistant View ───────────────────────── */
const COPILOT_TOPIC_PILLS = [
  { label: 'HR & Leave Policies', query: "What are NexaCorp's leave policies, annual entitlements, and balance deduction rules?" },
  { label: 'IT & Security Guidelines', query: "What are the IT security guidelines, VPN procedures, and hardware refresh cycles?" },
  { label: 'Procurement & OPEX Rules', query: "What are the expense reimbursement guidelines and procurement auto-approval thresholds?" },
  { label: 'Company Leadership & Hubs', query: "Who is the CEO and where are NexaCorp's dual headquarters and campuses located?" }
];

function CopilotChatView({
  user,
  chatThread,
  setChatThread,
  onEscalate,
  escalating,
  addToast
}) {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const messagesEndRef = useRef(null);
  const copilotViewRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatThread, isTyping]);

  useEffect(() => {
    // Auto-scroll the assistant into view upon activation
    copilotViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSendMessage = async (customPrompt = null) => {
    const textToSend = (customPrompt !== null ? customPrompt : input).trim();
    if (!textToSend || isTyping) return;

    const userMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const nextThread = [...chatThread, userMessage];
    setChatThread(nextThread);
    if (!customPrompt) setInput('');
    setIsTyping(true);

    try {
      const historyPayload = nextThread.map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text
      }));

      const res = await requestsAPI.sendHelperChat({
        message: textToSend,
        history: historyPayload
      });

      const reply = res.reply || 'I have verified your inquiry against active enterprise policy directives.';
      const botMessage = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatThread((prev) => [...prev, botMessage]);
    } catch (err) {
      console.error('Chat error:', err);
      const errReply = {
        id: `bot-err-${Date.now()}`,
        sender: 'bot',
        text: 'The AI Helpdesk Assistant encountered a network disruption. Please retry or click "Escalate to Human Specialist" below.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatThread((prev) => [...prev, errReply]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopy = (id, text) => {
    const plain = text.replace(/[#*`_~]/g, '');
    navigator.clipboard.writeText(plain);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setChatThread([
      {
        id: 'welcome',
        sender: 'bot',
        text: `**Welcome to NexaCorp Enterprise AI Assistant**\n\nI am your verified corporate knowledge companion. You can ask me anything about:\n• **Leadership & Global Hubs**: CEO Vikramaditya Mehta, Bengaluru (Outer Ring Road) & Chennai (TRIL Infopark) dual campuses\n• **Hybrid Workplace Directives**: Up to 3 days/week remote policy and 10:30 AM – 5:00 PM IST core collaboration hours\n• **Leave & Benefits**: 12 Annual Paid + 6 Casual + 10 Sick leaves, live MySQL balance deduction, and HR Lead escalation rules\n• **Expense Guidelines**: Concur reimbursement submissions within 30 days and ₹1,00,000 automated approval threshold\n\nHow can I help you today?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    addToast?.('info', 'New Conversation', 'Chat conversation reset.');
  };

  return (
    <div ref={copilotViewRef} className="copilot-container">
      {/* Top Context Bar */}
      <div className="copilot-header">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shadow-xs">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-slate-900 tracking-tight">
                NexaCorp AI Helpdesk Assistant
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                Session Grounded
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Autonomous multi-turn assistant grounded in verified NexaCorp enterprise directives
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetChat}
          className="btn-executive btn-executive-secondary btn-executive-sm"
        >
          <RotateCcw size={13} />
          <span>New Conversation</span>
        </button>
      </div>

      {/* Quick-Ask Topic Chips */}
      <div className="copilot-chip-strip">
        <span className="text-xs font-bold text-slate-500 self-center mr-1">
          Quick Topics:
        </span>
        {COPILOT_TOPIC_PILLS.map((topic, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleSendMessage(topic.query)}
            disabled={isTyping}
            className="copilot-chip"
          >
            <Sparkles size={11} className="text-indigo-600" />
            <span>{topic.label}</span>
          </button>
        ))}
      </div>

      {/* Message Stream */}
      <div className="copilot-messages">
        {chatThread.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-3 max-w-3xl ${isUser ? 'self-end flex-row-reverse' : 'self-start'}`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                  isUser ? 'bg-indigo-600 text-white shadow-xs' : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                {isUser ? user?.name?.slice(0, 2).toUpperCase() || 'ME' : <Bot size={15} />}
              </div>

              <div className={`copilot-msg-bubble ${isUser ? 'user' : 'assistant'}`}>
                {isUser ? (
                  <div className="text-xs leading-relaxed">{msg.text}</div>
                ) : (
                  <div>
                    <StructuredResponse content={msg.text} />
                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check size={12} className="text-emerald-600" />
                            <span className="text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Copy Response</span>
                          </>
                        )}
                      </button>
                      <span className="text-[10px] text-slate-400 font-mono">{msg.timestamp}</span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}

        {isTyping && (
          <div className="flex gap-3 self-start max-w-md items-center">
            <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
              <Bot size={15} />
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Synthesizing verified policy response</span>
              <div className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.3s]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Action Bar */}
      <div className="copilot-input-bar">
        <button
          type="button"
          onClick={() => onEscalate?.()}
          disabled={escalating}
          className="btn-executive btn-executive-secondary btn-executive-sm shrink-0"
          title="Escalate inquiry directly to Human Specialist Lead"
        >
          {escalating ? (
            <div className="w-3.5 h-3.5 border-2 border-slate-400 border-t-indigo-600 rounded-full animate-spin" />
          ) : (
            <ArrowUpRight size={14} className="text-amber-600" />
          )}
          <span>Escalate to Human Specialist</span>
        </button>

        <input
          type="text"
          placeholder="Ask anything about NexaCorp leave, hybrid work, procurement limits, or IT policies..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          disabled={isTyping}
          className="form-input-executive"
        />

        <button
          type="button"
          onClick={() => handleSendMessage()}
          disabled={!input.trim() || isTyping}
          className="btn-executive btn-executive-primary btn-executive-sm shrink-0"
        >
          <Send size={14} />
          <span>Send</span>
        </button>
      </div>
    </div>
  );
}

/* ── Main Employee Portal Component ───────────────────── */
export default function EmployeePortal({
  user,
  liveState,
  addToast,
  activeView = 'portal',
  onNavigate,
  onEscalatedCountChange
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('0');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Workflow pipeline states
  const [animStage, setAnimStage] = useState(0); // 0: idle, 1..4: running, 5: done
  const [latestResult, setLatestResult] = useState(null);
  const [escalating, setEscalating] = useState(false);

  // My requests tracking
  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [selectedAuditTicket, setSelectedAuditTicket] = useState(null);

  const prevRequestsRef = useRef([]);
  const requestsTableRef = useRef(null);
  const [activeFeedbackRow, setActiveFeedbackRow] = useState(null);
  const [rowCritique, setRowCritique] = useState('');
  const [submittingRowFeedback, setSubmittingRowFeedback] = useState(false);

  // Sub-tabs: 'portal' (Submit & Track) vs 'assistant' (AI Helpdesk)
  const isAssistantView = activeView === 'assistant';

  const scrollToRequests = (filter = null) => {
    if (filter) setStatusFilter(filter);
    if (activeView === 'assistant') {
      onNavigate?.('portal');
    }
    setTimeout(() => {
      requestsTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  useEffect(() => {
    if (activeView === 'requests') {
      scrollToRequests();
    }
  }, [activeView]);

  const handleRowFeedback = async (ticket, satisfied) => {
    if (submittingRowFeedback) return;
    setSubmittingRowFeedback(true);
    try {
      const res = await requestsAPI.submitFeedback(ticket.id, {
        satisfied,
        comment: rowCritique.trim()
      });
      setActiveFeedbackRow(null);
      setRowCritique('');
      if (satisfied) {
        addToast?.('success', 'Satisfaction Confirmed', `Resolution for ${ticket.ticket_code} marked satisfactory.`);
      } else {
        addToast?.('info', 'Agent Rework Triggered', `Ticket ${ticket.ticket_code} rework cycle dispatched.`);
        setAnimStage(1);
        setTimeout(() => setAnimStage(3), 400);
        setTimeout(() => setAnimStage(4), 800);
        setTimeout(() => setAnimStage(5), 1200);
        setLatestResult({
          request: res.request,
          workflow: { current_status: res.new_status },
          predictions: {
            category: res.request.predicted_category,
            priority: res.request.predicted_priority,
            estimated_hours: res.request.estimated_hours
          }
        });
      }
      await fetchRequests(true);
    } catch (err) {
      addToast?.('danger', 'Feedback Error', err.response?.data?.error || 'Failed to submit feedback.');
    } finally {
      setSubmittingRowFeedback(false);
    }
  };

  // Copilot chat state
  const [chatThread, setChatThread] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: `**Welcome to NexaCorp Enterprise AI Assistant**\n\nI am your verified corporate knowledge companion. You can ask me anything about:\n• **Leadership & Global Hubs**: CEO Vikramaditya Mehta, Bengaluru & Chennai dual campuses\n• **Hybrid Workplace**: Up to 3 days/week remote policy and core collaboration hours\n• **Leave & Benefits**: Annual quota, balance tracking, and lead escalation rules\n• **Expense Guidelines**: Concur reimbursement claims and auto-approval limits\n\nHow can I help you today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const fetchRequests = async (silent = false) => {
    try {
      if (!silent) setLoadingRequests(true);
      const params = user?.id ? { user_id: user.id } : {};
      const data = await requestsAPI.getAll(params);
      const incoming = data.requests || [];

      // Check for notifications on transitions
      if (prevRequestsRef.current.length > 0) {
        for (const req of incoming) {
          const prev = prevRequestsRef.current.find((r) => r.id === req.id);
          if (prev && prev.status === 'PROCESSING' && req.status === 'RESOLVED') {
            addToast?.('success', 'Ticket Auto-Resolved', `${req.ticket_code} verified and marked RESOLVED.`);
          }
          if (prev && !prev.status?.startsWith('ESCALATED') && req.status?.startsWith('ESCALATED')) {
            addToast?.('warning', 'Ticket Escalated', `${req.ticket_code} routed to domain specialist lead.`);
          }
        }
      }
      prevRequestsRef.current = incoming;
      setRequests(incoming);

      const escalatedTickets = incoming.filter(
        (r) => r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY'
      );
      if (onEscalatedCountChange) {
        onEscalatedCountChange(escalatedTickets.length);
      }
    } catch (err) {
      console.error('Failed to load employee requests:', err);
    } finally {
      if (!silent) setLoadingRequests(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    const timer = setInterval(() => fetchRequests(true), 5000);
    return () => clearInterval(timer);
  }, [user?.id]);

  // Handle smart prompt pill click
  const handleSelectPill = (pill) => {
    setDescription(pill.prompt);
    setAmount(String(pill.amount));
    setSubmitError(null);
  };

  // Handle request submission with animated 4-stage transitions
  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!description.trim()) {
      setSubmitError('Please describe your enterprise request.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setLatestResult(null);
    setAnimStage(1);

    try {
      // Stage 1: Ingestion
      await new Promise((r) => setTimeout(r, 450));
      setAnimStage(2);

      // Perform API call
      const data = await requestsAPI.create({
        description: description.trim(),
        amount: parseFloat(amount) || 0,
        user_id: user?.id
      });

      // Stage 3: Specialist Agent Execution
      await new Promise((r) => setTimeout(r, 450));
      setAnimStage(3);

      // Stage 4: Governance Commit
      await new Promise((r) => setTimeout(r, 400));
      setAnimStage(4);

      await new Promise((r) => setTimeout(r, 300));
      setLatestResult(data);
      setAnimStage(5);

      addToast?.(
        'success',
        'Request Orchestrated',
        `Ticket ${data.request?.ticket_code} entered lifecycle: ${data.workflow?.current_status}.`
      );

      // If Helper Agent, forward into copilot thread and auto-switch to Helpdesk Assistant
      const isHelper = data.predictions?.category === 'Helper' ||
                       data.workflow?.assigned_agent?.includes('Helper') ||
                       data.request?.predicted_category === 'Helper';

      if (isHelper) {
        const botReply = data.request?.resolution_summary || data.workflow?.resolution_summary || data.workflow?.summary_action;
        const submittedQuestion = description.trim();

        setChatThread((prev) => [
          ...prev,
          {
            id: `req-u-${data.request?.id || Date.now()}`,
            sender: 'user',
            text: submittedQuestion,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          },
          {
            id: `req-b-${data.request?.id || Date.now()}`,
            sender: 'bot',
            text: botReply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        addToast?.('info', 'AI Assistant Answered', 'General inquiry resolved and opened directly in your Helpdesk conversation.');

        // Automatically switch to the AI Helpdesk Assistant tab and scroll into view without manual tab switching
        setTimeout(() => {
          onNavigate?.('assistant');
        }, 500);
      }

      setDescription('');
      setAmount('0');
      await fetchRequests(true);
    } catch (err) {
      setAnimStage(0);
      const msg = err.response?.data?.error || 'Failed to process request. Make sure backend is running.';
      setSubmitError(msg);
      addToast?.('danger', 'Submission Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle escalating an inquiry to HR Lead
  const handleEscalateHelper = async (requestId) => {
    const targetId = requestId || latestResult?.request?.id || requests.find((r) => r.predicted_category === 'Helper')?.id;
    if (!targetId) {
      addToast?.('warning', 'Escalation Notice', 'No recent inquiry ticket found to escalate.');
      return;
    }

    setEscalating(true);
    try {
      await requestsAPI.escalate(targetId, {
        reason: 'Employee requested manual review for policy clarification.',
        target_lead: 'HR'
      });
      addToast?.('info', 'Escalated to HR Lead', `Ticket #${targetId} escalated to Priya Nair.`);
      await fetchRequests(true);
      if (latestResult?.request?.id === targetId) {
        setLatestResult((prev) => ({
          ...prev,
          workflow: { ...prev.workflow, current_status: 'ESCALATED_TO_HR' }
        }));
      }
    } catch (err) {
      addToast?.('danger', 'Escalation Failed', err.response?.data?.error || 'Failed to escalate.');
    } finally {
      setEscalating(false);
    }
  };

  // Derived metric counts
  const availableLeave = liveState?.leave_balance ?? user?.leave_balance ?? 12;
  const opexBudget = liveState?.opex_budget ?? 300000;
  const inFlightCount = requests.filter((r) => r.status === 'PROCESSING').length;
  const resolvedCount = requests.filter((r) => r.status === 'RESOLVED').length;

  // Filter requests
  const filteredRequests = requests.filter((r) => {
    let match = true;
    if (statusFilter === 'RESOLVED') match = r.status === 'RESOLVED';
    else if (statusFilter === 'PROCESSING') match = r.status === 'PROCESSING';
    else if (statusFilter === 'ESCALATED') match = r.status?.startsWith('ESCALATED') || r.status === 'FLAGGED_ANOMALY';

    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      r.ticket_code?.toLowerCase().includes(q) ||
      r.description?.toLowerCase().includes(q) ||
      r.predicted_category?.toLowerCase().includes(q);

    return match && matchSearch;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* ── Top Executive KPI Strip ───────────────────────── */}
      <div className="kpi-strip">
        {/* Available Leave Balance */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Available Leave Balance</span>
            <div className="kpi-tile-icon-box bg-sky-50 text-sky-600 border border-sky-200">
              <UserCheck size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value">{availableLeave} <span className="text-sm font-bold text-slate-500">Days</span></div>
            <div className="kpi-tile-sub">Accrued annual quota (MySQL ledger)</div>
            <div className="kpi-progress-track">
              <div
                className="kpi-progress-fill bg-sky-500"
                style={{ width: `${Math.min(100, (availableLeave / 18) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Engineering OPEX Budget in ₹ */}
        <div className="kpi-tile">
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Engineering OPEX Budget</span>
            <div className="kpi-tile-icon-box bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Building size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value font-mono">₹{Number(opexBudget).toLocaleString('en-IN')}</div>
            <div className="kpi-tile-sub">Quarterly capital requisition limit</div>
            <div className="kpi-progress-track">
              <div
                className="kpi-progress-fill bg-emerald-500"
                style={{ width: `${Math.min(100, (opexBudget / 500000) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Active In-Flight Tickets */}
        <div
          className="kpi-tile cursor-pointer hover:border-amber-300 transition-all hover:shadow-md"
          onClick={() => scrollToRequests('PROCESSING')}
          title="Click to view and filter In-Flight requests"
        >
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Active In-Flight Tickets</span>
            <div className="kpi-tile-icon-box bg-amber-50 text-amber-600 border border-amber-200">
              <Clock size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value text-amber-700 flex items-center gap-2">
              <span>{inFlightCount}</span>
              {inFlightCount > 0 && (
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
              )}
            </div>
            <div className="kpi-tile-sub">Runbooks executing via Autonomous Monitor (Click to view)</div>
          </div>
        </div>

        {/* Resolved Requests */}
        <div
          className="kpi-tile cursor-pointer hover:border-indigo-300 transition-all hover:shadow-md"
          onClick={() => scrollToRequests('RESOLVED')}
          title="Click to view and filter Resolved requests"
        >
          <div className="kpi-tile-top">
            <span className="kpi-tile-label">Resolved Requests</span>
            <div className="kpi-tile-icon-box bg-indigo-50 text-indigo-600 border border-indigo-200">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div>
            <div className="kpi-tile-value text-indigo-700">{resolvedCount}</div>
            <div className="kpi-tile-sub">Committed with audit verification (Click to view)</div>
          </div>
        </div>
      </div>

      {/* ── Sub-Tab Segmented Controls ─────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center p-1 bg-slate-200/70 rounded-xl border border-slate-300/60 shadow-xs">
          <button
            type="button"
            onClick={() => onNavigate?.('portal')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
              !isAssistantView
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap size={14} />
            <span>Submit & Track Requests</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('assistant')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
              isAssistantView
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles size={14} />
            <span>AI Helpdesk Assistant</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => fetchRequests()}
          disabled={loadingRequests}
          className="btn-executive btn-executive-secondary btn-executive-sm"
        >
          <RefreshCw size={13} className={loadingRequests ? 'animate-spin' : ''} />
          <span>Refresh State</span>
        </button>
      </div>

      {/* ── VIEW 1: Submit & Track Requests ─────────────────── */}
      {!isAssistantView && (
        <>
          {/* Smart Example Prompt Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Zap size={13} className="text-amber-500" />
              Example Prompts:
            </span>
            {PROMPT_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => handleSelectPill(pill)}
                className="px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-xs font-semibold text-slate-700 transition-all cursor-pointer shadow-xs hover:text-indigo-700"
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Structured Request Composer */}
          <div className="card-executive">
            <div className="card-executive-header">
              <div>
                <div className="card-executive-title">
                  <Send size={16} className="text-indigo-600" />
                  <span>Autonomous Request Intake Composer</span>
                </div>
                <div className="card-executive-subtitle">
                  Describe your enterprise need; our multi-agent triage engine classifies category, scores SLA, and dispatches the domain runbook.
                </div>
              </div>
            </div>

            <div className="card-executive-body">
              {submitError && (
                <div className="p-3 mb-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="text-rose-600 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Request Description</label>
                  <textarea
                    rows={3}
                    placeholder="e.g. 'Need three days off next week for family function' or 'Please order 10 wireless noise-canceling headsets for team'..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="form-textarea-executive"
                  />
                </div>

                <div className="flex items-end justify-between flex-wrap gap-4">
                  <div className="flex flex-col gap-1.5 w-full sm:w-64">
                    <label className="text-xs font-bold text-slate-700">
                      Requisition Amount in ₹ (Procurement Capex)
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-slate-400 font-mono font-bold text-sm">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="form-input-executive pl-8 font-mono"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-executive btn-executive-primary btn-executive-lg"
                  >
                    {submitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        <span>Orchestrating Multi-Agent Runbook...</span>
                      </>
                    ) : (
                      <>
                        <Send size={16} />
                        <span>Dispatch to Orchestrator</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Signature Animated Component: Live Agent Workflow Visualizer */}
          <AgentWorkflowVisualizer
            activeStage={animStage}
            isSubmitting={submitting}
            result={latestResult}
            currentTicket={requests[0]}
          />

          {/* Razor-Sharp My Requests Registry */}
          <div ref={requestsTableRef} className="card-executive">
            <div className="card-executive-header">
              <div className="flex items-center gap-3">
                <div className="card-executive-title">
                  <FileText size={16} className="text-indigo-600" />
                  <span>My Enterprise Requests Ledger</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
                  {filteredRequests.length} Total
                </span>
              </div>

              {/* Filters, View Switcher & Search */}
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

                <div className="flex gap-1">
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'PROCESSING', label: 'In-Flight' },
                    { id: 'RESOLVED', label: 'Resolved' },
                    { id: 'ESCALATED', label: 'Escalated' }
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStatusFilter(chip.id)}
                      className={`btn-executive btn-executive-xs ${
                        statusFilter === chip.id ? 'btn-executive-primary' : 'btn-executive-ghost'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="relative flex items-center">
                  <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search tickets..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="form-input-executive pl-8 py-1.5 text-xs w-44"
                  />
                </div>
              </div>
            </div>

            {loadingRequests && requests.length === 0 ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                <div className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                <span className="text-xs font-semibold">Loading request ledger...</span>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="p-14 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                <FileText size={36} className="text-slate-300" />
                <span className="text-sm font-bold text-slate-700">No matching requests found</span>
                <span className="text-xs text-slate-500">Submit a new request above or adjust your search filter.</span>
              </div>
            ) : viewMode === 'cards' ? (
              /* ── STRUCTURED CARDS VIEW: Scannable, Pro-Grade Layout ── */
              <div className="flex flex-col gap-3.5 p-4 sm:p-5">
                {filteredRequests.map((req) => {
                  const prog = STATUS_PROGRESS[req.status] || 50;
                  const catStyle = CATEGORY_STYLES[req.predicted_category] || CATEGORY_STYLES['General'];
                  const isProcessing = req.status === 'PROCESSING';
                  const isResolved = req.status === 'RESOLVED';
                  const isEscalated = req.status?.startsWith('ESCALATED') || req.status === 'FLAGGED_ANOMALY';
                  const rawOutcome = stripMarkdownAndSymbols(
                    req.resolution_summary ||
                    req.agent_logs?.[req.agent_logs.length - 1]?.action_taken ||
                    req.agent_logs?.[0]?.action_taken ||
                    'Workflow in-flight. Awaiting checkpoint completion.'
                  );

                  return (
                    <motion.div
                      key={req.id}
                      whileHover={{ y: -1 }}
                      className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-all flex flex-col gap-3 relative overflow-hidden"
                    >
                      {/* Left status & domain indicator stripe */}
                      <div
                        className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                          isResolved ? 'bg-emerald-500' :
                          isProcessing ? 'bg-amber-500' :
                          isEscalated ? 'bg-rose-500' :
                          'bg-indigo-500'
                        }`}
                      />

                      {/* Top Row: Ticket ID, Created Time, Status Badge & Metadata Pills */}
                      <div className="flex items-center justify-between flex-wrap gap-2.5 pl-2.5">
                        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                          <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                            {req.ticket_code}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {new Date(req.created_at).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                          <span className={`badge-status ${req.status}`}>
                            {isProcessing && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
                            {req.status}
                          </span>
                        </div>

                        {/* Metadata Pills: Domain, Priority, SLA, Amount, Progress */}
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <span
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                            style={{
                              background: catStyle.bg,
                              color: catStyle.color,
                              borderColor: `${catStyle.color}35`
                            }}
                          >
                            {req.predicted_category || 'General'}
                          </span>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              req.predicted_priority === 'High' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                              req.predicted_priority === 'Medium' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                              'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {req.predicted_priority || 'Normal'}
                          </span>

                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            SLA: {req.estimated_hours}h
                          </span>

                          {Number(req.amount || 0) > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              ₹{Number(req.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          )}

                          {/* Progress Indicator */}
                          <div className="flex items-center gap-1.5 pl-1.5 py-0.5">
                            <div className="w-14 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isResolved ? 'bg-emerald-500' :
                                  isProcessing ? 'bg-amber-500' :
                                  isEscalated ? 'bg-rose-500' : 'bg-indigo-500'
                                }`}
                                style={{ width: `${prog}%` }}
                              />
                            </div>
                            <span className="font-mono text-[10px] text-slate-500 font-bold">{prog}%</span>
                          </div>
                        </div>
                      </div>

                      {/* Description Title */}
                      <div className="pl-2.5">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug m-0">
                          {req.description}
                        </h3>
                      </div>

                      {/* Two-Line Clamped Outcome Preview & Action Button */}
                      <div className="pl-2.5 flex items-start justify-between gap-3.5 flex-wrap sm:flex-nowrap">
                        <div className="flex-1 min-w-0 bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                            <Sparkles size={11} className="text-indigo-600" />
                            <span>Outcome / Action Taken</span>
                          </div>
                          <p className="line-clamp-2 text-xs font-medium text-slate-700 leading-relaxed m-0" title={rawOutcome}>
                            {rawOutcome}
                          </p>

                          {/* Inline Satisfaction / Rework Buttons */}
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            {req.feedback_status === 'SATISFIED' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                <Check size={10} />
                                Satisfied
                              </span>
                            )}

                            {req.rework_count > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                                <RotateCcw size={10} />
                                Reworked (x{req.rework_count})
                              </span>
                            )}

                            {req.status === 'RESOLVED' && req.feedback_status !== 'SATISFIED' && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={submittingRowFeedback}
                                  onClick={() => handleRowFeedback(req, true)}
                                  className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Check size={11} />
                                  <span>Mark Satisfied</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={submittingRowFeedback}
                                  onClick={() => {
                                    setActiveFeedbackRow(activeFeedbackRow === req.id ? null : req.id);
                                    setRowCritique('');
                                  }}
                                  className="px-2.5 py-1 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <RotateCcw size={11} />
                                  <span>Request Rework</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {activeFeedbackRow === req.id && (
                            <div className="mt-2.5 p-2.5 rounded-lg bg-white border border-slate-200 flex flex-col gap-2">
                              <span className="text-[11px] font-bold text-slate-700">
                                What was missing or needs adjustment?
                              </span>
                              <input
                                type="text"
                                placeholder="e.g. Please clarify or dispatch on-site technician..."
                                value={rowCritique}
                                onChange={(e) => setRowCritique(e.target.value)}
                                className="form-input-executive text-xs py-1"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={submittingRowFeedback}
                                  onClick={() => handleRowFeedback(req, false)}
                                  className="btn-executive btn-executive-primary btn-executive-xs"
                                >
                                  <RotateCcw size={11} />
                                  <span>Re-run Agent</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveFeedbackRow(null)}
                                  className="btn-executive btn-executive-ghost btn-executive-xs"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Clear Audit Trail Action Button */}
                        <button
                          type="button"
                          onClick={() => setSelectedAuditTicket(req)}
                          className="btn-executive btn-executive-secondary btn-executive-sm shrink-0 self-center flex items-center gap-1.5"
                        >
                          <FileText size={13} className="text-indigo-600" />
                          <span>Audit Trail</span>
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              /* ── VIEWPORT-SAFE TABLE VIEW ── */
              <div className="w-full overflow-x-auto rounded-b-xl">
                <table className="executive-table w-full text-left border-collapse text-xs table-fixed min-w-[960px]">
                  <colgroup>
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '26%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '10%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Ticket Code</th>
                      <th>Description</th>
                      <th>Outcome / Action Taken</th>
                      <th>Domain</th>
                      <th>Priority & SLA</th>
                      <th>Amount</th>
                      <th>Audit & Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((req) => {
                      const prog = STATUS_PROGRESS[req.status] || 50;
                      const catStyle = CATEGORY_STYLES[req.predicted_category] || CATEGORY_STYLES['General'];
                      const isProcessing = req.status === 'PROCESSING';

                      return (
                        <tr key={req.id}>
                          <td className="font-mono text-xs font-bold text-indigo-700 whitespace-nowrap">
                            {req.ticket_code}
                          </td>
                          <td className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate" title={req.description}>
                              {req.description}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {new Date(req.created_at).toLocaleString([], {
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
                              title={req.resolution_summary || req.agent_logs?.[0]?.action_taken}
                            >
                              {stripMarkdownAndSymbols(
                                req.resolution_summary ||
                                req.agent_logs?.[req.agent_logs.length - 1]?.action_taken ||
                                req.agent_logs?.[0]?.action_taken
                              )}
                            </div>
                          </td>
                          <td>
                            <span
                              className="px-2 py-0.5 rounded text-[11px] font-bold"
                              style={{ background: catStyle.bg, color: catStyle.color }}
                            >
                              {req.predicted_category || 'General'}
                            </span>
                          </td>
                          <td>
                            <div className="flex flex-col gap-0.5">
                              <span
                                className={`text-xs font-bold ${
                                  req.predicted_priority === 'High' ? 'text-rose-600' :
                                  req.predicted_priority === 'Medium' ? 'text-amber-600' : 'text-emerald-600'
                                }`}
                              >
                                {req.predicted_priority || 'Normal'}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 font-semibold">{req.estimated_hours}h SLA</span>
                            </div>
                          </td>
                          <td className="font-mono font-bold text-xs text-slate-800 whitespace-nowrap">
                            ₹{Number(req.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <span className={`badge-status ${req.status}`}>
                                {isProcessing && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
                                {req.status}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedAuditTicket(req)}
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
        </>
      )}

      {/* ── VIEW 2: AI Helpdesk Assistant Copilot ─────────────── */}
      {isAssistantView && (
        <CopilotChatView
          user={user}
          chatThread={chatThread}
          setChatThread={setChatThread}
          onEscalate={handleEscalateHelper}
          escalating={escalating}
          addToast={addToast}
        />
      )}

      {/* Slide-Over Execution Audit Ledger Drawer */}
      {selectedAuditTicket && (
        <AuditTimelineModal
          request={selectedAuditTicket}
          onClose={() => setSelectedAuditTicket(null)}
          onTicketUpdated={() => fetchRequests(true)}
        />
      )}
    </div>
  );
}
