import React, { useEffect, useState } from 'react';
import {
  Users,
  GraduationCap,
  BookOpen,
  CalendarCheck,
  CreditCard,
  FileSpreadsheet,
  TrendingUp,
  Building2,
  Plus,
  Megaphone,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../lib/utils';
import { Button, GlassCard, SkeletonRows, StatCard, StatusText } from '../ui/Primitives';
import type { DashboardRoute } from '../layout/DashboardShell';

const CHART_COLORS = ['#6366F1', '#06B6D4', '#3B82F6', '#8B5CF6', '#10B981'];

export function DashboardOverview({ onNavigate }: { onNavigate: (r: DashboardRoute) => void }) {
  const { user, apiFetch } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/dashboard')
      .then((res) => {
        setData(res);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [apiFetch]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/5 animate-pulse" />
          ))}
        </div>
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <GlassCard>
        <p className="text-sm text-rose-400">{error || 'Unable to load dashboard analytics.'}</p>
      </GlassCard>
    );
  }

  if (user?.roleName === 'ADMIN') {
    const { stats, charts, recent } = data;
    return (
      <div className="space-y-6">
        {/* Quick Actions */}
        <GlassCard className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Quick Institutional Actions</h2>
            <p className="text-xs text-slate-400">Jump directly into high-frequency administrative tasks</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onNavigate('students')}>
              <Plus className="w-3.5 h-3.5" /> Add Student
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('teachers')}>
              <Plus className="w-3.5 h-3.5" /> Add Teacher
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('attendance')}>
              <CalendarCheck className="w-3.5 h-3.5" /> Mark Attendance
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('examinations')}>
              <FileSpreadsheet className="w-3.5 h-3.5" /> Create Exam
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('reports')}>
              <BarChart3 className="w-3.5 h-3.5" /> Generate Report
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('announcements')}>
              <Megaphone className="w-3.5 h-3.5" /> Announcement
            </Button>
          </div>
        </GlassCard>

        {/* 8 Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Students" value={stats.totalStudents} subtext="Active enrollments" icon={<GraduationCap className="w-4 h-4" />} />
          <StatCard label="Total Teachers" value={stats.totalTeachers} subtext="Academic faculty" icon={<Users className="w-4 h-4" />} />
          <StatCard label="Total Classes" value={stats.totalClasses} subtext="Active sections" icon={<Building2 className="w-4 h-4" />} />
          <StatCard label="Total Courses" value={stats.totalCourses} subtext="Degree programs" icon={<BookOpen className="w-4 h-4" />} />
          <StatCard label="Today's Attendance" value={`${stats.todayAttendancePct}%`} subtext="Latest recorded session" icon={<CalendarCheck className="w-4 h-4" />} />
          <StatCard label="Pending Fees" value={formatCurrency(stats.pendingFees)} subtext="Outstanding receivables" icon={<CreditCard className="w-4 h-4" />} />
          <StatCard label="Total Revenue" value={formatCurrency(stats.totalRevenue)} subtext="Collected tuition fees" icon={<TrendingUp className="w-4 h-4" />} />
          <StatCard label="Upcoming Examinations" value={stats.upcomingExams} subtext="Scheduled assessments" icon={<FileSpreadsheet className="w-4 h-4" />} />
        </div>

        {/* Analytics Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Attendance Trend (Last 7 Sessions)</h3>
              <span className="text-xs text-slate-400 font-mono">Percentage %</span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.attendanceTrend}>
                  <defs>
                    <linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                  <Area type="monotone" dataKey="rate" stroke="#06B6D4" strokeWidth={2} fill="url(#attFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Fee Collection vs Pending by Program</h3>
              <span className="text-xs text-slate-400 font-mono">USD</span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.feeChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                  <Bar dataKey="collected" name="Collected" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Department-Wise Student Distribution</h3>
              <span className="text-xs text-slate-400 font-mono">Headcount</span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.departmentDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                  <Bar dataKey="students" name="Students" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="teachers" name="Faculty" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <GlassCard className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">Gender Distribution</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.genderDist} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={3}>
                      {charts.genderDist.map((_: unknown, idx: number) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-4 text-xs text-slate-300">
                {charts.genderDist.map((g: { name: string; value: number }, i: number) => (
                  <span key={g.name} className="font-mono tabular-nums">
                    <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                    {g.name}: {g.value}
                  </span>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">Academic Performance Avg</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.performanceChart} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                    <YAxis dataKey="subject" type="category" stroke="#94A3B8" fontSize={11} width={58} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                    <Bar dataKey="average" fill="#8B5CF6" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </div>
        </div>

        {/* Recent Activities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Recently Enrolled Students</h3>
              <button onClick={() => onNavigate('students')} className="text-xs text-cyan-300 hover:text-cyan-200">
                View all
              </button>
            </div>
            <div className="divide-y divide-white/5">
              {recent.students.map((s: any) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-white">{s.fullName}</div>
                    <div className="text-xs text-slate-400 font-mono">
                      {s.studentCode} · {s.rollNumber}
                    </div>
                  </div>
                  <StatusText status={s.status} />
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Recent Fee Payments</h3>
              <button onClick={() => onNavigate('fees')} className="text-xs text-cyan-300 hover:text-cyan-200">
                View ledger
              </button>
            </div>
            <div className="divide-y divide-white/5">
              {recent.payments.map((p: any) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-white">{p.studentName}</div>
                    <div className="text-xs text-slate-400 font-mono">
                      {p.receiptNumber} · {p.method}
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                    {formatCurrency(p.amount)}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    );
  }

  if (user?.roleName === 'TEACHER') {
    const { stats, myClasses, myTimetable, announcements } = data;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard label="Assigned Classes" value={stats.assignedClasses} icon={<BookOpen className="w-4 h-4" />} />
          <StatCard label="Assigned Students" value={stats.assignedStudents} icon={<GraduationCap className="w-4 h-4" />} />
          <StatCard label="Subjects Taught" value={stats.assignedSubjects} icon={<FileSpreadsheet className="w-4 h-4" />} />
          <StatCard label="Assignments" value={stats.activeAssignments} icon={<CalendarCheck className="w-4 h-4" />} />
          <StatCard label="Active Exams" value={stats.upcomingExams} icon={<TrendingUp className="w-4 h-4" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">My Assigned Classes</h3>
              <Button size="sm" variant="secondary" onClick={() => onNavigate('attendance')}>
                Mark Attendance
              </Button>
            </div>
            <div className="divide-y divide-white/5">
              {myClasses.map((c: any) => (
                <div key={c.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-white">{c.name}-{c.section}</div>
                    <div className="text-xs text-slate-400">Semester {c.semester} · Room {c.roomNumber}</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => onNavigate('students')}>
                    View Roster
                  </Button>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Teaching Schedule</h3>
              <button onClick={() => onNavigate('timetable')} className="text-xs text-cyan-300">
                Full timetable
              </button>
            </div>
            <div className="divide-y divide-white/5">
              {myTimetable.slice(0, 5).map((slot: any) => (
                <div key={slot.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-white">{slot.dayOfWeek}</div>
                    <div className="text-xs text-slate-400">{slot.room}</div>
                  </div>
                  <span className="font-mono text-xs text-cyan-300 tabular-nums">
                    {slot.startTime} – {slot.endTime}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        <GlassCard className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-white">Faculty Announcements</h3>
          <div className="divide-y divide-white/5">
            {announcements.map((a: any) => (
              <div key={a.id} className="py-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-medium text-white text-sm">{a.title}</span>
                  <StatusText status={a.priority} />
                </div>
                <p className="text-xs text-slate-400 mt-1">{a.content}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    );
  }

  // STUDENT DASHBOARD
  const { stats, student, myPublishedResults, myAssignments, announcements } = data;
  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-cyan-300 font-mono">{student.studentCode} · Roll {student.rollNumber}</div>
          <h2 className="font-display text-xl font-bold text-white mt-0.5">Welcome, {student.fullName}</h2>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => onNavigate('assignments')}>View Assignments</Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('results')}>Report Card</Button>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Attendance Rate" value={`${stats.attendancePct}%`} subtext={`${stats.totalClassesAttended}/${stats.totalSessions} sessions`} icon={<CalendarCheck className="w-4 h-4" />} />
        <StatCard label="Academic Average" value={`${stats.averageScore}%`} subtext="Published exams" icon={<TrendingUp className="w-4 h-4" />} />
        <StatCard label="Pending Fees" value={formatCurrency(stats.pendingFeeBalance)} subtext="Current balance" icon={<CreditCard className="w-4 h-4" />} />
        <StatCard label="Pending Tasks" value={stats.pendingAssignments} subtext="Assignments due" icon={<BookOpen className="w-4 h-4" />} />
        <StatCard label="Upcoming Exams" value={stats.upcomingExams} subtext="Scheduled tests" icon={<FileSpreadsheet className="w-4 h-4" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Recent Published Results</h3>
            <button onClick={() => onNavigate('results')} className="text-xs text-cyan-300">View all</button>
          </div>
          {myPublishedResults.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No published examination results yet.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {myPublishedResults.slice(0, 5).map((r: any) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="text-slate-200 font-mono">{r.marksObtained} / {r.maxMarks} ({r.percentage}%)</span>
                  <span className="font-mono font-bold text-cyan-300">Grade {r.grade}</span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Latest Notices &amp; Assignments</h3>
            <button onClick={() => onNavigate('announcements')} className="text-xs text-cyan-300">All notices</button>
          </div>
          <div className="divide-y divide-white/5">
            {announcements.slice(0, 3).map((a: any) => (
              <div key={a.id} className="py-2.5">
                <div className="flex justify-between items-center text-sm">
                  <span className="font-medium text-white">{a.title}</span>
                  <StatusText status={a.priority} />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{a.content}</p>
              </div>
            ))}
            {myAssignments.slice(0, 2).map((asg: any) => (
              <div key={asg.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-200">{asg.title}</span>
                <span className="text-amber-300 font-mono">Due {asg.dueDate}</span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
