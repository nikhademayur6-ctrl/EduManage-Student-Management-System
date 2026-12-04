/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { PublicSite, type PublicPage } from './components/public/PublicSite';
import { AuthPages, type AuthViewMode } from './components/auth/AuthPages';
import { DashboardShell, type DashboardRoute } from './components/layout/DashboardShell';
import { DashboardOverview } from './components/modules/DashboardOverview';
import { StudentsModule } from './components/modules/StudentsModule';
import { TeachersModule } from './components/modules/TeachersModule';
import { AttendanceModule } from './components/modules/AttendanceModule';
import { ExamsResultsModule } from './components/modules/ExamsResultsModule';
import { FeesModule } from './components/modules/FeesModule';
import { AcademicsModule, TimetableModule } from './components/modules/AcademicsTimetableModule';
import { AssignmentsModule } from './components/modules/AssignmentsModule';
import { AnnouncementsModule, NotificationsModule } from './components/modules/AnnouncementsNotificationsModule';
import {
  ProfileModule,
  ReportsModule,
  SettingsModule,
  UsersAuditModule,
} from './components/modules/ReportsAdminModule';

function EduManageRouter() {
  const { isAuthenticated, user } = useAuth();
  const [surface, setSurface] = useState<'public' | 'auth' | 'dashboard'>('public');
  const [publicPage, setPublicPage] = useState<PublicPage>('landing');
  const [authMode, setAuthMode] = useState<AuthViewMode>('login');
  const [dashRoute, setDashRoute] = useState<DashboardRoute>('overview');

  if (!isAuthenticated || surface !== 'dashboard') {
    if (isAuthenticated && surface === 'auth') {
      setSurface('dashboard');
    }
    if (surface === 'auth') {
      return (
        <AuthPages
          mode={authMode}
          onChangeMode={setAuthMode}
          onBackHome={() => {
            setSurface('public');
            setPublicPage('landing');
          }}
          onSuccess={() => {
            setDashRoute('overview');
            setSurface('dashboard');
          }}
        />
      );
    }
    return (
      <PublicSite
        activePage={publicPage}
        onNavigate={(pg) => setPublicPage(pg)}
        onOpenAuth={(m) => {
          if (isAuthenticated) {
            setSurface('dashboard');
          } else {
            setAuthMode(m);
            setSurface('auth');
          }
        }}
      />
    );
  }

  const role = user?.roleName || 'STUDENT';

  // Client-side RBAC guard (mirrors strict server-side enforcement)
  const renderProtectedRoute = () => {
    if (dashRoute === 'overview') return <DashboardOverview onNavigate={setDashRoute} />;
    if (dashRoute === 'students') {
      if (role === 'STUDENT') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <StudentsModule />;
    }
    if (dashRoute === 'teachers') {
      if (role !== 'ADMIN') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <TeachersModule />;
    }
    if (dashRoute === 'attendance') return <AttendanceModule />;
    if (dashRoute === 'examinations') return <ExamsResultsModule defaultTab="exams" />;
    if (dashRoute === 'results') return <ExamsResultsModule defaultTab="results" />;
    if (dashRoute === 'fees') {
      if (role === 'TEACHER') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <FeesModule />;
    }
    if (dashRoute === 'academics') return <AcademicsModule />;
    if (dashRoute === 'timetable') return <TimetableModule />;
    if (dashRoute === 'assignments') return <AssignmentsModule />;
    if (dashRoute === 'announcements') return <AnnouncementsModule />;
    if (dashRoute === 'notifications') return <NotificationsModule />;
    if (dashRoute === 'reports') {
      if (role !== 'ADMIN') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <ReportsModule />;
    }
    if (dashRoute === 'users') {
      if (role !== 'ADMIN') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <UsersAuditModule />;
    }
    if (dashRoute === 'settings') {
      if (role !== 'ADMIN') return <AuthPages mode="unauthorized" onChangeMode={() => setDashRoute('overview')} onBackHome={() => setDashRoute('overview')} onSuccess={() => {}} />;
      return <SettingsModule />;
    }
    if (dashRoute === 'profile') return <ProfileModule />;
    return <DashboardOverview onNavigate={setDashRoute} />;
  };

  return (
    <DashboardShell activeRoute={dashRoute} onNavigate={setDashRoute}>
      {renderProtectedRoute()}
    </DashboardShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <EduManageRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
