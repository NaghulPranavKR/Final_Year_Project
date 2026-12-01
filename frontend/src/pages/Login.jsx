import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  LogIn,
  UserPlus,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Cpu,
  Layers,
  Mail,
  Lock,
  User,
  Building,
  Sparkles,
  CheckCircle2,
  Briefcase,
  Wrench,
  ShoppingBag,
  Shield,
  Activity,
  Zap,
  Laptop,
  Sun,
  Moon
} from 'lucide-react';
import { authAPI } from '../services/api';

const DEPARTMENTS = [
  'Engineering',
  'IT Support',
  'Human Resources',
  'Procurement & Finance',
  'Product Operations',
  'Customer Success',
  'Legal & Compliance',
  'General'
];

const ROLE_PERSONAS = [
  {
    role: 'EMPLOYEE',
    title: 'Employee',
    name: 'Rahul Sharma',
    email: 'rahul@company.com',
    dept: 'Engineering',
    icon: User,
    accent: 'var(--primary)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-light)',
    tagBg: 'var(--primary-subtle)',
    tagColor: 'var(--primary)',
    desc: 'Self-service intake, leave balance & engineering expense requests'
  },
  {
    role: 'HR_LEAD',
    title: 'HR Lead',
    name: 'Priya Nair',
    email: 'priya.hr@company.com',
    dept: 'People Operations',
    icon: Briefcase,
    accent: 'var(--info)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-light)',
    tagBg: 'var(--info-subtle)',
    tagColor: 'var(--info-text)',
    desc: 'Talent requisitions, leave balance deficits & policy exception reviews'
  },
  {
    role: 'IT_LEAD',
    title: 'IT Lead',
    name: 'Arjun Mehta',
    email: 'arjun.it@company.com',
    dept: 'Cyber Defense & Ops',
    icon: Wrench,
    accent: 'var(--domain-it)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-light)',
    tagBg: 'var(--domain-it-subtle)',
    tagColor: 'var(--domain-it)',
    desc: 'Hardware workstation RMA escalations & privileged access governance'
  },
  {
    role: 'PROCUREMENT_LEAD',
    title: 'Procurement Lead',
    name: 'Meera Krishnan',
    email: 'meera.proc@company.com',
    dept: 'Sourcing & OPEX',
    icon: ShoppingBag,
    accent: 'var(--success)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-light)',
    tagBg: 'var(--success-subtle)',
    tagColor: 'var(--success)',
    desc: 'Capex thresholds, vendor quotes & departmental OPEX governance'
  },
  {
    role: 'ADMIN',
    title: 'Operations Admin',
    name: 'Executive Admin',
    email: 'admin@company.com',
    dept: 'Executive Operations',
    icon: Shield,
    accent: 'var(--warning)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-light)',
    tagBg: 'var(--warning-subtle)',
    tagColor: 'var(--warning)',
    desc: 'Autonomous agent mesh oversight, global audit registry & overrides'
  }
];

export default function Login({ onLoginSuccess, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regDept, setRegDept] = useState('Engineering');
  const [regRole, setRegRole] = useState('EMPLOYEE');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const doLogin = async (em, pw) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await authAPI.login(em, pw);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onLoginSuccess?.(data.user, data.token);
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed. Please verify server connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = (e) => {
    e?.preventDefault();
    if (!email || !password) {
      setError('Please provide your corporate email address and password.');
      return;
    }
    doLogin(email.trim(), password);
  };

  const handleRegisterSubmit = async (e) => {
    e?.preventDefault();
    if (!regName.trim() || !regEmail.trim() || !regPassword) {
      setError('All fields are required.');
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await authAPI.register({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        role: regRole,
        department: regDept
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setSuccess('Enterprise profile provisioned successfully.');
      setTimeout(() => onLoginSuccess?.(data.user, data.token), 400);
    } catch (err) {
      setError(err.response?.data?.error || 'Account provisioning failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-executive-canvas">
      {/* Subtle Architectural Dot/Grid Canvas Background */}
      <div className="login-arch-grid" aria-hidden="true" />

      {/* Top Header Command Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-8 py-3.5 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200">
            <Bot size={20} />
          </div>
          <div>
            <div className="font-extrabold text-sm text-slate-900 tracking-tight flex items-center gap-2">
              <span>NexaCorp Enterprise Operations Hub</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                PROD v3.0
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              Autonomous Multi-Agent Workflow Infrastructure
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Live System Health Badge */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold tracking-wide">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
            </span>
            <span className="hidden sm:inline">All Autonomous Agents Operational</span>
            <span className="sm:hidden">Operational</span>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 transition-all cursor-pointer shadow-xs"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? (
                <Sun size={16} className="text-amber-400" />
              ) : (
                <Moon size={16} className="text-slate-600" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Showcase Grid */}
      <main className="relative z-10 flex-1 max-w-7xl mx-auto w-full px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column (7 cols): Architecture Showcase & 1-Click Role Personas */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          {/* Hero Header */}
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold mb-3">
              <Sparkles size={13} />
              <span>Next-Generation Multi-Agent Enterprise Orchestration</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight mb-3">
              Intelligent Enterprise Operations <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-indigo-700 to-emerald-600">
                Autonomous Command Hub
              </span>
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              Seamlessly unify request intake, intent triage, automated policy execution, rate-card procurement, and lead exception routing with complete cryptographic audit logging.
            </p>
          </div>

          {/* 5 One-Click Role Personas */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                <Zap size={14} className="text-amber-500" />
                <span>Instant 1-Click Persona Access</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                Pre-Configured Enterprise Roles
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ROLE_PERSONAS.map((persona) => {
                const IconComponent = persona.icon;
                return (
                  <motion.button
                    key={persona.role}
                    type="button"
                    onClick={() => doLogin(persona.email, '123456')}
                    disabled={loading}
                    whileHover={{ y: -3, boxShadow: '0 12px 25px -4px rgba(15, 23, 42, 0.08)' }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className="p-4 rounded-xl border border-slate-200 bg-white text-left flex flex-col justify-between gap-3 shadow-xs hover:border-indigo-300 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-xs"
                          style={{ background: persona.accent }}
                        >
                          <IconComponent size={16} />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: persona.accent }}>
                            {persona.title}
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-indigo-600 transition-colors">
                            {persona.name}
                          </h3>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold" style={{ background: persona.tagBg, color: persona.tagColor }}>
                        {persona.dept}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {persona.desc}
                    </p>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 group-hover:text-indigo-600 transition-colors font-semibold">
                      <span className="font-mono text-[11px] text-slate-500">{persona.email}</span>
                      <span className="flex items-center gap-1 text-[11px] text-indigo-600 font-bold">
                        Launch <ArrowRight size={12} />
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Operational Metrics Strip */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            <div className="flex flex-col gap-0.5">
              <span className="text-xl font-extrabold text-slate-900 tracking-tight">100%</span>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Triage Accuracy</span>
            </div>
            <div className="flex flex-col gap-0.5 sm:pl-4 pt-2 sm:pt-0">
              <span className="text-xl font-extrabold text-slate-900 tracking-tight">4</span>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Specialist Desks</span>
            </div>
            <div className="flex flex-col gap-0.5 sm:pl-4 pt-2 sm:pt-0">
              <span className="text-xl font-extrabold text-slate-900 tracking-tight font-mono">₹1,00,000</span>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Auto-Approve Cap</span>
            </div>
            <div className="flex flex-col gap-0.5 sm:pl-4 pt-2 sm:pt-0">
              <span className="text-xl font-extrabold text-slate-900 tracking-tight font-mono">&lt; 10s</span>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Runbook Fulfillment</span>
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Interactive Form Card */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-200/50 p-7 flex flex-col gap-6">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {mode === 'login' ? 'Authentication Command Portal' : 'Register Enterprise ID'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Access live service catalogs, real-time requests, and domain approvals'
                  : 'Provision verified corporate credentials within your business unit'}
              </p>
            </div>

            {/* Segmented Auth Tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setSuccess(null);
                }}
                className={`py-2 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'login' ? 'bg-white text-indigo-700 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                <LogIn size={14} />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setSuccess(null);
                }}
                className={`py-2 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'register' ? 'bg-white text-indigo-700 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                <UserPlus size={14} />
                <span>Create Account</span>
              </button>
            </div>

            {/* Status Feedback Banners */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
                >
                  <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </motion.div>
              )}
              {success && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2"
                >
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>{success}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form */}
            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Corporate Email Address</label>
                  <div className="relative flex items-center">
                    <Mail size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="e.g. rahul@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 transition-all placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Access Password</label>
                  <div className="relative flex items-center">
                    <Lock size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 transition-all placeholder:text-slate-400 font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-indigo-200 transition-all cursor-pointer disabled:opacity-50 mt-1"
                >
                  {loading ? (
                    <div className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  ) : (
                    <>
                      <span>Sign In to Hub</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Full Name</label>
                  <div className="relative flex items-center">
                    <User size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="e.g. Vikramaditya Mehta"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 transition-all placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Corporate Email</label>
                  <div className="relative flex items-center">
                    <Mail size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="name@company.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 transition-all placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Department</label>
                    <select
                      value={regDept}
                      onChange={(e) => setRegDept(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 bg-white"
                    >
                      {DEPARTMENTS.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Password</label>
                    <input
                      type="password"
                      placeholder="Min 5 chars"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Role Designation</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { r: 'EMPLOYEE', label: 'Employee', Icon: UserCheck },
                      { r: 'ADMIN', label: 'Operations Admin', Icon: ShieldCheck }
                    ].map(({ r, label, Icon }) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRegRole(r)}
                        className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          regRole === r
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-700 shadow-xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon size={14} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-indigo-200 transition-all cursor-pointer disabled:opacity-50 mt-1"
                >
                  {loading ? (
                    <div className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  ) : (
                    <>
                      <span>Complete Account Provisioning</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Compliance & Security Footer */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-500 font-medium">
              <ShieldCheck size={14} className="text-emerald-600" />
              <span>TLS 1.3 Encrypted • Zero Vendor Disclosures • Role-Based Access</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
