import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, FileText, Save, Shield, Upload, UserCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { downloadTabularReportPdf, exportToCsv, formatCurrency } from '../../lib/utils';
import {
  Button,
  GlassCard,
  Input,
  SkeletonRows,
  StatusText,
} from '../ui/Primitives';
import type {
  AuditLogEntry,
  GradingRule,
  InstitutionSettings,
  SafeUser,
  UserRole,
} from '../../types/edumanage';

export function ReportsModule() {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [classId, setClassId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (classId) qs.set('classId', classId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const res = await apiFetch(`/api/reports?${qs.toString()}`);
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, classId, departmentId, startDate, endDate, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading || !data) return <SkeletonRows count={5} />;

  const reports = [
    {
      id: 'enrollment',
      title: 'Student Enrollment Report',
      desc: `${data.students.length} enrolled students matching active filters.`,
      exportCsv: () => {
        exportToCsv(
          'student_enrollment_report.csv',
          ['Student ID', 'Name', 'Email', 'Department', 'Class', 'Admission Date', 'Status'],
          data.students.map((s: any) => [
            s.studentCode,
            s.fullName,
            s.email,
            data.departments.find((d: any) => d.id === s.departmentId)?.name || s.departmentId,
            data.classes.find((c: any) => c.id === s.classId)?.name || s.classId,
            s.admissionDate,
            s.status,
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Student Enrollment Report',
          `Total Records: ${data.students.length}`,
          ['ID', 'Name', 'Email', 'Roll No', 'Admission', 'Status'],
          data.students.map((s: any) => [s.studentCode, s.fullName, s.email, s.rollNumber, s.admissionDate, s.status]),
          'student_enrollment_report.pdf'
        );
      },
    },
    {
      id: 'attendance',
      title: 'Student Attendance Report',
      desc: `${data.attendance.length} session logs across selected dates.`,
      exportCsv: () => {
        exportToCsv(
          'student_attendance_report.csv',
          ['Date', 'Student', 'Class', 'Status', 'Remarks'],
          data.attendance.map((a: any) => [
            a.date,
            data.students.find((s: any) => s.id === a.studentId)?.fullName || a.studentId,
            data.classes.find((c: any) => c.id === a.classId)?.name || a.classId,
            a.status,
            a.remarks || '',
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Student Attendance Report',
          `Total Entries: ${data.attendance.length}`,
          ['Date', 'Student', 'Status', 'Remarks'],
          data.attendance.slice(0, 60).map((a: any) => [
            a.date,
            data.students.find((s: any) => s.id === a.studentId)?.fullName || a.studentId,
            a.status,
            a.remarks || '-',
          ]),
          'student_attendance_report.pdf'
        );
      },
    },
    {
      id: 'teachers',
      title: 'Teacher Faculty Report',
      desc: `${data.teachers.length} active faculty members.`,
      exportCsv: () => {
        exportToCsv(
          'teacher_report.csv',
          ['Teacher ID', 'Full Name', 'Email', 'Department', 'Qualification', 'Status'],
          data.teachers.map((t: any) => [
            t.teacherCode,
            t.fullName,
            t.email,
            data.departments.find((d: any) => d.id === t.departmentId)?.name || t.departmentId,
            t.qualification,
            t.employmentStatus,
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Teacher Faculty Report',
          `Faculty Count: ${data.teachers.length}`,
          ['Code', 'Name', 'Email', 'Qualification', 'Status'],
          data.teachers.map((t: any) => [t.teacherCode, t.fullName, t.email, t.qualification, t.employmentStatus]),
          'teacher_report.pdf'
        );
      },
    },
    {
      id: 'exams',
      title: 'Examination & Academic Performance Report',
      desc: `${data.results.length} graded subject entries across examinations.`,
      exportCsv: () => {
        exportToCsv(
          'academic_performance_report.csv',
          ['Student', 'Subject', 'Marks', 'Max Marks', 'Percentage', 'Grade', 'Outcome'],
          data.results.map((r: any) => [
            data.students.find((s: any) => s.id === r.studentId)?.fullName || r.studentId,
            data.subjects.find((sub: any) => sub.id === r.subjectId)?.name || r.subjectId,
            r.marksObtained,
            r.maxMarks,
            `${r.percentage}%`,
            r.grade,
            r.passed ? 'PASS' : 'FAIL',
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Academic Performance Report',
          `Evaluated Records: ${data.results.length}`,
          ['Student', 'Subject', 'Score', 'Percentage', 'Grade', 'Result'],
          data.results.map((r: any) => [
            data.students.find((s: any) => s.id === r.studentId)?.fullName || r.studentId,
            data.subjects.find((sub: any) => sub.id === r.subjectId)?.code || r.subjectId,
            `${r.marksObtained}/${r.maxMarks}`,
            `${r.percentage}%`,
            r.grade,
            r.passed ? 'PASS' : 'FAIL',
          ]),
          'academic_performance_report.pdf'
        );
      },
    },
    {
      id: 'fee-collection',
      title: 'Fee Collection Report',
      desc: `Total collected: ${formatCurrency(data.fees.reduce((s: number, f: any) => s + f.paidAmount, 0))}`,
      exportCsv: () => {
        exportToCsv(
          'fee_collection_report.csv',
          ['Student', 'Fee Title', 'Total', 'Paid', 'Balance', 'Status'],
          data.fees.map((f: any) => [
            data.students.find((s: any) => s.id === f.studentId)?.fullName || f.studentId,
            f.title,
            f.totalAmount,
            f.paidAmount,
            Math.max(0, f.totalAmount - f.paidAmount),
            f.status,
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Fee Collection Report',
          `Total Invoices: ${data.fees.length}`,
          ['Student', 'Fee Title', 'Total', 'Paid', 'Status'],
          data.fees.map((f: any) => [
            data.students.find((s: any) => s.id === f.studentId)?.fullName || f.studentId,
            f.title,
            formatCurrency(f.totalAmount),
            formatCurrency(f.paidAmount),
            f.status,
          ]),
          'fee_collection_report.pdf'
        );
      },
    },
    {
      id: 'pending-fees',
      title: 'Pending & Overdue Fee Report',
      desc: `${data.fees.filter((f: any) => f.status !== 'PAID').length} accounts with remaining balance.`,
      exportCsv: () => {
        const pending = data.fees.filter((f: any) => f.status !== 'PAID');
        exportToCsv(
          'pending_fees_report.csv',
          ['Student', 'Fee Title', 'Balance Due', 'Due Date', 'Status'],
          pending.map((f: any) => [
            data.students.find((s: any) => s.id === f.studentId)?.fullName || f.studentId,
            f.title,
            Math.max(0, f.totalAmount - f.paidAmount),
            f.dueDate,
            f.status,
          ])
        );
      },
      exportPdf: () => {
        const pending = data.fees.filter((f: any) => f.status !== 'PAID');
        downloadTabularReportPdf(
          'Pending Fee Report',
          `Outstanding Accounts: ${pending.length}`,
          ['Student', 'Fee Title', 'Balance Due', 'Due Date', 'Status'],
          pending.map((f: any) => [
            data.students.find((s: any) => s.id === f.studentId)?.fullName || f.studentId,
            f.title,
            formatCurrency(Math.max(0, f.totalAmount - f.paidAmount)),
            f.dueDate,
            f.status,
          ]),
          'pending_fees_report.pdf'
        );
      },
    },
    {
      id: 'departments',
      title: 'Department Summary Report',
      desc: `${data.departments.length} academic departments across campus.`,
      exportCsv: () => {
        exportToCsv(
          'department_report.csv',
          ['Code', 'Department', 'Head', 'Students', 'Faculty'],
          data.departments.map((d: any) => [
            d.code,
            d.name,
            d.headName,
            data.students.filter((s: any) => s.departmentId === d.id).length,
            data.teachers.filter((t: any) => t.departmentId === d.id).length,
          ])
        );
      },
      exportPdf: () => {
        downloadTabularReportPdf(
          'Department Summary Report',
          `Departments: ${data.departments.length}`,
          ['Code', 'Department', 'Head', 'Students', 'Faculty'],
          data.departments.map((d: any) => [
            d.code,
            d.name,
            d.headName,
            data.students.filter((s: any) => s.departmentId === d.id).length,
            data.teachers.filter((t: any) => t.departmentId === d.id).length,
          ]),
          'department_report.pdf'
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <GlassCard className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-sm text-white"
        >
          <option value="">All Departments</option>
          {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-sm text-white"
        >
          <option value="">All Classes</option>
          {data.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
        </select>
        <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Start Date" />
        <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="End Date" />
      </GlassCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {reports.map((rep) => (
          <GlassCard key={rep.id} className="flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium">
                <BarChart3 className="w-4 h-4" />
                <span>Institutional Report</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-white">{rep.title}</h3>
              <p className="text-xs text-slate-400">{rep.desc}</p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <Button size="sm" variant="secondary" onClick={() => { rep.exportCsv(); showToast(`Downloaded ${rep.title} (CSV)`, 'success'); }}>
                <Download className="w-3.5 h-3.5" /> CSV Export
              </Button>
              <Button size="sm" onClick={() => { rep.exportPdf(); showToast(`Downloaded ${rep.title} (PDF)`, 'success'); }}>
                <FileText className="w-3.5 h-3.5" /> PDF Export
              </Button>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

export function UsersAuditModule() {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: SafeUser[]; auditLogs: AuditLogEntry[] }>('/api/users');
      setUsers(res.users);
      setAuditLogs(res.auditLogs);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleActive = async (u: SafeUser) => {
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      showToast(`Account ${!u.isActive ? 'activated' : 'deactivated'}.`, 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update user', 'error');
    }
  };

  const changeRole = async (u: SafeUser, roleName: UserRole) => {
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ roleName }),
      });
      showToast(`Role updated to ${roleName}.`, 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Role update failed', 'error');
    }
  };

  if (loading) return <SkeletonRows count={5} />;

  return (
    <div className="space-y-6">
      <GlassCard className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2 text-sm font-semibold text-white">
          <Shield className="w-4 h-4 text-cyan-300" />
          <span>System Accounts &amp; Role Control ({users.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-white">{u.fullName}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{u.email}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.roleName}
                      onChange={(e) => changeRole(u, e.target.value as UserRole)}
                      className="rounded-lg bg-slate-950/80 border border-white/10 px-2.5 py-1 text-xs text-white"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="TEACHER">TEACHER</option>
                      <option value="STUDENT">STUDENT</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <StatusText status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => toggleActive(u)}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <GlassCard className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">Security &amp; Activity Audit Log</h3>
        <div className="divide-y divide-white/5 max-h-72 overflow-y-auto text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-cyan-300">{log.action}</span>{' '}
                <span className="text-slate-300">· {log.details}</span>
                <div className="text-slate-500">{log.actorEmail} ({log.entity})</div>
              </div>
              <span className="font-mono text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

export function SettingsModule() {
  const { apiFetch, refreshMe } = useAuth();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<InstitutionSettings | null>(null);
  const [storageMode, setStorageMode] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ settings: InstitutionSettings; storageMode: string }>('/api/settings')
      .then((res) => {
        setSettings(res.settings);
        setStorageMode(res.storageMode);
      })
      .catch(() => {});
  }, [apiFetch]);

  if (!settings) return <SkeletonRows count={4} />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      await refreshMe();
      showToast('Institutional settings updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateRule = (idx: number, minPercentage: number) => {
    setSettings((s) => {
      if (!s) return s;
      const next = [...s.gradingScale];
      next[idx] = { ...next[idx], minPercentage };
      return { ...s, gradingScale: next };
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Institution Configuration</h2>
          <span className="text-xs font-mono text-slate-400">Persistence: {storageMode}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Institution Name"
            value={settings.institutionName}
            onChange={(e) => setSettings({ ...settings, institutionName: e.target.value })}
          />
          <Input
            label="Institution Code"
            value={settings.institutionCode}
            onChange={(e) => setSettings({ ...settings, institutionCode: e.target.value })}
          />
          <Input
            label="Registrar Email"
            value={settings.contactEmail}
            onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
          />
          <Input
            label="Campus Address"
            value={settings.address}
            onChange={(e) => setSettings({ ...settings, address: e.target.value })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={settings.allowSelfRegistration}
            onChange={(e) => setSettings({ ...settings, allowSelfRegistration: e.target.checked })}
          />
          Allow public student/teacher self-registration on Sign-Up page
        </label>
      </GlassCard>

      <GlassCard className="space-y-4">
        <h3 className="font-display text-base font-semibold text-white">Automated Grading Scale</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {settings.gradingScale.map((rule: GradingRule, idx: number) => (
            <div key={rule.grade} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-cyan-300">{rule.grade}</span>
                <span className="text-xs text-slate-400">{rule.label}</span>
              </div>
              <Input
                label="Min %"
                type="number"
                value={rule.minPercentage}
                onChange={(e) => updateRule(idx, Number(e.target.value))}
              />
            </div>
          ))}
        </div>
      </GlassCard>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Institutional Settings'}
        </Button>
      </div>
    </form>
  );
}

export function ProfileModule() {
  const { user, student, teacher, apiFetch, refreshMe } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      showToast('Profile photo must be under 1.8 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone, avatarUrl }),
      });
      await refreshMe();
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password change failed', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <GlassCard className="space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserCircle className="w-4 h-4 text-cyan-300" />
          <span>Personal Profile</span>
        </div>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-4">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="w-16 h-16 rounded-2xl object-cover" />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-xl font-bold text-indigo-200">
                {fullName.charAt(0)}
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Change Photo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
          <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Email" disabled value={user?.email || ''} />
          <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {student && (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-300 space-y-1 font-mono">
              <div>Student Code: {student.studentCode} · Roll: {student.rollNumber}</div>
              <div>Guardian: {student.guardianName} ({student.guardianContact})</div>
            </div>
          )}
          {teacher && (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-300 space-y-1 font-mono">
              <div>Faculty Code: {teacher.teacherCode}</div>
              <div>Qualification: {teacher.qualification}</div>
            </div>
          )}
          <Button type="submit">Save Profile</Button>
        </form>
      </GlassCard>

      <GlassCard className="space-y-5">
        <h3 className="font-display text-sm font-semibold text-white">Security &amp; Password</h3>
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <Input
            label="Current Password"
            type="password"
            required
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
          />
          <Input
            label="New Password (min 8 chars)"
            type="password"
            minLength={8}
            required
            value={pwForm.newPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
          />
          <Button type="submit" variant="secondary">Update Password</Button>
        </form>
      </GlassCard>
    </div>
  );
}
