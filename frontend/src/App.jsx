import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Bot,
  LogOut,
  LayoutDashboard,
  FileText,
  Briefcase,
  Sparkles,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
  UserCheck,
  Building,
  Activity,
  Send,
  Sun,
  Moon
} from 'lucide-react';
import Login from './pages/Login';
import EmployeePortal from './pages/EmployeePortal';
import AdminDashboard from './pages/AdminDashboard';
import SpecialistDesk from './pages/SpecialistDesk';
import { authAPI } from './services/api';

/* ── Toast Notification Stack ─────────────────────────── */
function ToastStack({ toasts, onRemove }) {
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type} ${t.removing ? 'removing' : ''}`}>
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5"
            style={{
              background:
                t.type === 'success' ? 'var(--success-subtle)' :
                t.type === 'warning' ? 'var(--warning-subtle)' :
                t.type === 'danger'  ? 'var(--danger-subtle)' : 'var(--primary-subtle)',
              color:
                t.type === 'success' ? 'var(--success)' :
                t.type === 'warning' ? 'var(--warning)' :
                t.type === 'danger'  ? 'var(--danger)' : 'var(--primary)'
            }}
          >
            {t.type === 'success' ? <CheckCircle2 size={15} /> :
             t.type === 'warning' ? <AlertTriangle size={15} /> :
             t.type === 'danger'  ? <AlertTriangle size={15} /> : <Info size={15} />}
          </div>
          <div className="toast-body">
            <div className="toast-title">{t.title}</div>
            <div className="toast-msg">{t.message}</div>
          </div>
          <button className="text-slate-400 hover:text-slate-600 cursor-pointer p-1" onClick={() => onRemove(t.id)} aria-label="Close notification">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── Executive Top Navigation Bar ──────────────────────── */
function ExecutiveNavbar({
  user,
  activeView,
  onNavigate,
  onLogout,
  escalatedCount,
  liveState,
  theme,
  onToggleTheme
}) {
  const role = (user?.role || 'EMPLOYEE').toUpperCase();
  const isAdmin = role === 'ADMIN';
  const isSpecialist = ['HR_LEAD', 'IT_LEAD', 'PROCUREMENT_LEAD'].includes(role);

  const initials = user?.name
    ? user.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  const roleAvatarColor =
    isAdmin ? '#D97706' :
    role === 'HR_LEAD' ? '#0284C7' :
    role === 'IT_LEAD' ? '#7C3AED' :
    role === 'PROCUREMENT_LEAD' ? '#059669' :
    '#4F46E5';

  const lowLeave = liveState?.leave_balance !== undefined && liveState.leave_balance < 3;
  const lowBudget = liveState?.opex_budget !== undefined && liveState.opex_budget < 50000;

  return (
    <header className="executive-navbar max-w-full overflow-x-clip px-3 sm:px-6 gap-2 sm:gap-4 shrink-0">
      {/* Brand & Workspace Title */}
      <div className="nav-brand-group shrink-0 min-w-0 gap-2 sm:gap-3">
        <div className="nav-logo-mark shrink-0">
          <Bot size={20} />
        </div>
        <div className="nav-brand-text min-w-0">
          <div className="nav-brand-name flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
            <span>NexaCorp Operations Hub</span>
            <span className="hidden md:inline-flex px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
              ENTERPRISE
            </span>
          </div>
          <div className="nav-brand-sub hidden lg:block whitespace-nowrap text-[11px] text-slate-500">
            Autonomous Multi-Agent Workflow Engine
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav className="nav-tab-cluster min-w-0 overflow-x-auto max-w-full py-1 px-1 gap-1">
        {/* Admin Command Center */}
        {isAdmin && (
          <button
            type="button"
            className={`nav-tab-btn px-2.5 py-1.5 gap-1.5 whitespace-nowrap text-xs font-bold shrink-0 ${activeView === 'admin' ? 'active' : ''}`}
            onClick={() => onNavigate('admin')}
          >
            <LayoutDashboard size={14} />
            <span>Command Center</span>
          </button>
        )}

        {/* Specialist Decision Desk */}
        {(isSpecialist || isAdmin) && (
          <button
            type="button"
            className={`nav-tab-btn px-2.5 py-1.5 gap-1.5 whitespace-nowrap text-xs font-bold shrink-0 ${activeView === 'specialist' ? 'active' : ''}`}
            onClick={() => onNavigate('specialist')}
          >
            <Briefcase size={14} />
            <span>Specialist Desk</span>
            {escalatedCount > 0 && (
              <span className="nav-badge-pill">{escalatedCount}</span>
            )}
          </button>
        )}

        {/* Employee Self-Service Intake */}
        <button
          type="button"
          className={`nav-tab-btn px-2.5 py-1.5 gap-1.5 whitespace-nowrap text-xs font-bold shrink-0 ${activeView === 'portal' ? 'active' : ''}`}
          onClick={() => onNavigate('portal')}
        >
          <Zap size={14} />
          <span>Service Hub</span>
        </button>

        {/* My Requests Tracker */}
        <button
          type="button"
          className={`nav-tab-btn px-2.5 py-1.5 gap-1.5 whitespace-nowrap text-xs font-bold shrink-0 ${activeView === 'requests' ? 'active' : ''}`}
          onClick={() => onNavigate('requests')}
        >
          <FileText size={14} />
          <span>My Requests</span>
        </button>

        {/* AI Helpdesk Assistant */}
        <button
          type="button"
          className={`nav-tab-btn px-2.5 py-1.5 gap-1.5 whitespace-nowrap text-xs font-bold shrink-0 ${activeView === 'assistant' ? 'active' : ''}`}
          onClick={() => onNavigate('assistant')}
        >
          <Sparkles size={14} />
          <span>AI Helpdesk Assistant</span>
        </button>
      </nav>

      {/* Right Controls: Telemetry, User Chip, Sign Out */}
      <div className="nav-actions-group shrink-0 flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        {/* Live Engine Heartbeat Pill */}
        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
          </span>
          <span className="whitespace-nowrap">Engine Online</span>
        </div>

        {/* Live Leave Balance Pill - Hidden for Executive Operations Admin */}
        {!isAdmin && liveState?.leave_balance !== undefined && (
          <div
            className={`hidden md:flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
              lowLeave
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
            title="Accrued MySQL Leave Balance"
          >
            <UserCheck size={12} className={lowLeave ? 'text-amber-600' : 'text-slate-500'} />
            <span className="text-slate-500 font-medium whitespace-nowrap">Leave:</span>
            <span className="font-mono">{liveState.leave_balance}d</span>
          </div>
        )}

        {/* Live Department OPEX Budget Pill - Hidden for Executive Operations Admin */}
        {!isAdmin && liveState?.opex_budget !== undefined && (
          <div
            className={`hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
              lowBudget
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
            title="Allocated Departmental OPEX Budget"
          >
            <Building size={12} className={lowBudget ? 'text-amber-600' : 'text-slate-500'} />
            <span className="text-slate-500 font-medium whitespace-nowrap">OPEX:</span>
            <span className="font-mono">₹{Number(liveState.opex_budget).toLocaleString('en-IN')}</span>
          </div>
        )}

        {/* User Profile Chip */}
        <div className="nav-user-chip py-1 px-2.5 gap-2 max-w-[140px] sm:max-w-[200px] min-w-0 shrink-0">
          <div className="user-avatar-badge" style={{ background: roleAvatarColor }}>
            {initials}
          </div>
          <div className="user-meta-stack min-w-0 overflow-hidden flex flex-col">
            <span className="user-meta-name truncate block text-xs font-bold max-w-full" title={user?.name || 'Authorized User'}>
              {user?.name || 'Authorized User'}
            </span>
            <span className="user-meta-role truncate block text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
              {role.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        {/* Clean Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Executive Light Mode' : 'Switch to Executive Dark Mode'}
          className="p-1.5 sm:p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-all cursor-pointer border border-transparent hover:border-slate-200 shrink-0"
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? (
            <Sun size={16} className="text-amber-400" />
          ) : (
            <Moon size={16} className="text-slate-600" />
          )}
        </button>

        {/* Clean Sign Out Button */}
        <button
          type="button"
          onClick={onLogout}
          title="Sign Out"
          className="p-1.5 sm:p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all cursor-pointer shrink-0"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}

/* ── Main Application Component ───────────────────────── */
export default function App() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('nexacorp-theme') || 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    localStorage.setItem('nexacorp-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);

  const role = user?.role || 'EMPLOYEE';
  const isAdmin = role === 'ADMIN';
  const isSpecialist = ['HR_LEAD', 'IT_LEAD', 'PROCUREMENT_LEAD'].includes(role);

  const defaultView = isAdmin ? 'admin' : isSpecialist ? 'specialist' : 'portal';
  const [activeView, setActiveView] = useState(defaultView);

  // Live telemetry state (leave balance & OPEX budget)
  const [liveState, setLiveState] = useState(null);

  // Toast notifications
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(0);

  // Escalated ticket count for navigation badge
  const [escalatedCount, setEscalatedCount] = useState(0);

  const addToast = useCallback((type, title, message) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, type, title, message, removing: false }]);
    setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, removing: true } : t)));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 300);
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, removing: true } : t)));
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 300);
  }, []);

  // Poll live telemetry state every 5 seconds
  const prevLiveStateRef = useRef(null);
  useEffect(() => {
    if (!user || !token) return;
    const fetchState = async () => {
      try {
        const data = await authAPI.getState(user.id);
        const prev = prevLiveStateRef.current;
        if (prev) {
          if (data.leave_balance < prev.leave_balance) {
            addToast(
              'info',
              'Leave Ledger Updated',
              `${prev.leave_balance - data.leave_balance} day(s) deducted. Remaining: ${data.leave_balance} days.`
            );
          }
          if (data.opex_budget < prev.opex_budget) {
            const diff = (prev.opex_budget - data.opex_budget).toLocaleString('en-IN');
            addToast(
              'info',
              'OPEX Budget Deducted',
              `₹${diff} allocated. Remaining balance: ₹${Number(data.opex_budget).toLocaleString('en-IN')}`
            );
          }
        }
        prevLiveStateRef.current = data;
        setLiveState(data);
      } catch {
        /* ignore network poll blips */
      }
    };

    fetchState();
    const interval = setInterval(fetchState, 5000);
    return () => clearInterval(interval);
  }, [user, token, addToast]);

  const handleLoginSuccess = (userData, userToken) => {
    setUser(userData);
    setToken(userToken);
    const isAdm = userData?.role === 'ADMIN';
    const isSpec = ['HR_LEAD', 'IT_LEAD', 'PROCUREMENT_LEAD'].includes(userData?.role);
    setActiveView(isAdm ? 'admin' : isSpec ? 'specialist' : 'portal');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setToken(null);
    setLiveState(null);
  };

  // If unauthenticated, show the flagship Login Command Center
  if (!token || !user) {
    return <Login onLoginSuccess={handleLoginSuccess} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <div className="executive-shell max-w-full overflow-x-clip">
      {/* Executive Sticky Navbar */}
      <ExecutiveNavbar
        user={user}
        activeView={activeView}
        onNavigate={setActiveView}
        onLogout={handleLogout}
        escalatedCount={escalatedCount}
        liveState={liveState}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Main Page Workspace */}
      <main className="executive-main">
        {(activeView === 'portal' || activeView === 'requests' || activeView === 'assistant') && (
          <EmployeePortal
            user={user}
            liveState={liveState}
            addToast={addToast}
            activeView={activeView}
            onNavigate={setActiveView}
            onEscalatedCountChange={setEscalatedCount}
          />
        )}
        {activeView === 'admin' && (
          <AdminDashboard
            user={user}
            addToast={addToast}
            onNavigate={setActiveView}
            onEscalatedCountChange={setEscalatedCount}
          />
        )}
        {activeView === 'specialist' && (
          <SpecialistDesk
            user={user}
            addToast={addToast}
            onEscalatedCountChange={setEscalatedCount}
          />
        )}
      </main>

      {/* Global Executive Toast Notification Stack */}
      <ToastStack toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
