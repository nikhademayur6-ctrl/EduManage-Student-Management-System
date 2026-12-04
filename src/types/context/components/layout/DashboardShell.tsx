import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  CalendarCheck,
  FileSpreadsheet,
  Award,
  CreditCard,
  BookOpen,
  Clock,
  ClipboardList,
  Megaphone,
  BarChart3,
  Shield,
  Settings,
  UserCircle,
  Bell,
  LogOut,
  Menu,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EduManageLogo } from '../ui/Primitives';
import type { NotificationItem } from '../../types/edumanage';

export type DashboardRoute =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'attendance'
  | 'examinations'
  | 'results'
  | 'fees'
  | 'academics'
  | 'timetable'
  | 'assignments'
  | 'announcements'
  | 'reports'
  | 'users'
  | 'settings'
  | 'profile'
  | 'notifications';

interface NavItem {
  id: DashboardRoute;
  label: string;
  icon: React.ReactNode;
}

export function DashboardShell({
  activeRoute,
  onNavigate,
  children,
}: {
  activeRoute: DashboardRoute;
  onNavigate: (route: DashboardRoute) => void;
  children: React.ReactNode;
}) {
  const { user, logout, apiFetch } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let active = true;
    apiFetch<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => {
        if (active) setNotifications(res.notifications);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiFetch, activeRoute]);

  const role = user?.roleName || 'STUDENT';

  const navItems: NavItem[] =
    role === 'ADMIN'
      ? [
          { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'students', label: 'Students', icon: <GraduationCap className="w-4 h-4" /> },
          { id: 'teachers', label: 'Teachers', icon: <Users className="w-4 h-4" /> },
          { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
          { id: 'examinations', label: 'Examinations', icon: <FileSpreadsheet className="w-4 h-4" /> },
          { id: 'results', label: 'Results & Grades', icon: <Award className="w-4 h-4" /> },
          { id: 'fees', label: 'Fees & Payments', icon: <CreditCard className="w-4 h-4" /> },
          { id: 'academics', label: 'Courses & Classes', icon: <BookOpen className="w-4 h-4" /> },
          { id: 'timetable', label: 'Timetable', icon: <Clock className="w-4 h-4" /> },
          { id: 'assignments', label: 'Assignments', icon: <ClipboardList className="w-4 h-4" /> },
          { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
          { id: 'reports', label: 'Reports & Export', icon: <BarChart3 className="w-4 h-4" /> },
          { id: 'users', label: 'Users & Audit', icon: <Shield className="w-4 h-4" /> },
          { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
          { id: 'profile', label: 'My Profile', icon: <UserCircle className="w-4 h-4" /> },
        ]
      : role === 'TEACHER'
      ? [
          { id: 'overview', label: 'Teacher Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'academics', label: 'My Classes', icon: <BookOpen className="w-4 h-4" /> },
          { id: 'students', label: 'My Students', icon: <GraduationCap className="w-4 h-4" /> },
          { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
          { id: 'examinations', label: 'Examinations', icon: <FileSpreadsheet className="w-4 h-4" /> },
          { id: 'results', label: 'Results', icon: <Award className="w-4 h-4" /> },
          { id: 'assignments', label: 'Assignments', icon: <ClipboardList className="w-4 h-4" /> },
          { id: 'timetable', label: 'Timetable', icon: <Clock className="w-4 h-4" /> },
          { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
          { id: 'profile', label: 'Profile', icon: <UserCircle className="w-4 h-4" /> },
        ]
      : [
          { id: 'overview', label: 'Student Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'profile', label: 'My Profile', icon: <UserCircle className="w-4 h-4" /> },
          { id: 'attendance', label: 'My Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
          { id: 'results', label: 'My Results', icon: <Award className="w-4 h-4" /> },
          { id: 'fees', label: 'My Fees', icon: <CreditCard className="w-4 h-4" /> },
          { id: 'timetable', label: 'My Timetable', icon: <Clock className="w-4 h-4" /> },
          { id: 'assignments', label: 'My Assignments', icon: <ClipboardList className="w-4 h-4" /> },
          { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
          { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
        ];

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeLabel = navItems.find((i) => i.id === activeRoute)?.label || 'Dashboard';

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <EduManageLogo compact={collapsed} />
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-gradient-to-r from-indigo-500/25 via-blue-500/15 to-transparent text-white border border-indigo-400/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className={isActive ? 'text-cyan-300' : 'text-slate-400'}>{item.icon}</span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#060913] via-[#0B1120] to-[#070B16] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-slate-950/70 backdrop-blur-xl border-r border-white/10 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 bg-[#090F1D] border-r border-white/10 h-full">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-white/10 bg-slate-950/40 backdrop-blur-xl flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>EduManage</span>
                <span aria-hidden="true">/</span>
                <span className="text-cyan-300">{role}</span>
              </div>
              <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-2xl bg-[#0C1324] border border-white/15 shadow-2xl p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <span className="text-sm font-semibold text-white">Notifications</span>
                  <button
                    onClick={markAllRead}
                    className="text-xs text-cyan-300 hover:text-cyan-200"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div key={n.id} className={`py-3 text-xs ${n.isRead ? 'opacity-65' : ''}`}>
                        <div className="font-medium text-white">{n.title}</div>
                        <p className="text-slate-400 mt-0.5">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <button
              onClick={() => onNavigate('profile')}
              className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="w-7 h-7 rounded-lg object-cover"
                />
              ) : (
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-xs font-bold text-white">
                  {user?.fullName?.charAt(0) || 'U'}
                </div>
              )}
              <div className="hidden sm:block text-left">
                <div className="text-xs font-medium text-white leading-none">{user?.fullName}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{user?.email}</div>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        <footer className="px-6 py-4 border-t border-white/10 text-center text-xs text-slate-400 no-print">
          © 2026 EduManage. Designed &amp; Developed by Mayur Nikhade. All Rights Reserved.
        </footer>
      </div>
    </div>
  );
}
