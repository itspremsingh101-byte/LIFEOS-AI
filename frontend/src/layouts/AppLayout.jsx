import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  Target,
  CalendarDays,
  Brain,
  BarChart3,
  Activity,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/agent', label: 'AI Agent', icon: Bot },
  { to: '/goals', label: 'My Goals', icon: Target },
  { to: '/planner', label: 'Daily Planner', icon: CalendarDays },
  { to: '/memory', label: 'My Memory', icon: Brain },
  { to: '/progress', label: 'Progress', icon: BarChart3 },
  { to: '/activity', label: 'Agent Activity', icon: Activity },
  { to: '/notifications', label: 'Notifications', icon: Bell, badgeKey: 'unread' },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppLayout() {
  const { user, aiConfigured, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    async function loadBadges() {
      try {
        const [notifRes, appRes] = await Promise.all([
          api.get('/notifications'),
          api.get('/approvals'),
        ]);
        if (!active) return;
        setUnreadCount(notifRes.data.data.unreadCount || 0);
        const pending = (appRes.data.data.approvals || []).filter((a) => a.status === 'pending').length;
        setPendingApprovals(pending);
      } catch {
        // Non-blocking badge fetch
      }
    }
    loadBadges();
    const timer = setInterval(loadBadges, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const renderNavLinks = (isCollapsed = false) => (
    <nav className="flex-1 space-y-1 px-2.5 py-3 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const showUnread = item.badgeKey === 'unread' && unreadCount > 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/15 text-white border border-violet-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="flex-1 truncate">{item.label}</span>}
            {!isCollapsed && showUnread && (
              <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#06080f] text-slate-100 flex">
      {/* Subtle top-left ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="absolute top-1/3 -right-40 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl" />
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-slate-800/80 bg-[#080d1a]/95 backdrop-blur-xl transition-all duration-200 z-20 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center shrink-0 shadow-lg shadow-violet-900/40">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <span className="font-bold tracking-tight text-white">LIFEOS</span>
                <span className="ml-1 text-xs font-semibold text-violet-400">AI</span>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavLinks(collapsed)}

        <div className="border-t border-slate-800/80 p-3 space-y-2">
          {!collapsed && (
            <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 px-3 py-2">
              <p className="text-xs font-medium text-slate-200 truncate">
                {user?.profile?.preferredName || user?.name}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#080d1a] border-r border-slate-800 flex flex-col z-10">
            <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <span className="font-bold text-white">LIFEOS AI</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-2 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(false)}
            <div className="p-3 border-t border-slate-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-rose-300 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="h-16 border-b border-slate-800/80 bg-[#070b15]/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  aiConfigured ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>
                {aiConfigured ? 'Gemini Flash Engine Ready' : 'Deterministic Engine Active (Add GEMINI_API_KEY for AI)'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {pendingApprovals > 0 && (
              <NavLink
                to="/notifications"
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{pendingApprovals} Approval Pending</span>
              </NavLink>
            )}
            <NavLink
              to="/agent"
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600/20 border border-violet-500/30 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/30 transition-colors"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open Agent</span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
