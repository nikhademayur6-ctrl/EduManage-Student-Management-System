import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CalendarCheck } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, GlassCard, SkeletonRows, StatusText } from '../ui/Primitives';
import type { AttendanceRecord, AttendanceStatus, ClassRoom, Student } from '../../types/edumanage';

export function AttendanceModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canMark = user?.roleName === 'ADMIN' || user?.roleName === 'TEACHER';

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        records: AttendanceRecord[];
        classes: ClassRoom[];
        students: Student[];
      }>('/api/attendance');
      setRecords(res.records);
      setClasses(res.classes);
      setStudents(res.students);
      if (!selectedClass && res.classes[0]) {
        setSelectedClass(res.classes[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load attendance', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedClass, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const classStudents = useMemo(
    () => students.filter((s) => !selectedClass || s.classId === selectedClass),
    [students, selectedClass]
  );

  // Sync draft statuses when class or date changes
  useEffect(() => {
    const nextStatuses: Record<string, AttendanceStatus> = {};
    const nextRemarks: Record<string, string> = {};
    classStudents.forEach((stu) => {
      const existing = records.find(
        (r) => r.studentId === stu.id && r.classId === stu.classId && r.date === selectedDate
      );
      nextStatuses[stu.id] = existing?.status || 'PRESENT';
      nextRemarks[stu.id] = existing?.remarks || '';
    });
    setDraftStatuses(nextStatuses);
    setDraftRemarks(nextRemarks);
  }, [classStudents, records, selectedDate]);

  const markAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    classStudents.forEach((s) => (next[s.id] = status));
    setDraftStatuses(next);
  };

  const handleSaveBulk = async () => {
    if (!selectedClass || classStudents.length === 0) return;
    setSaving(true);
    try {
      await apiFetch('/api/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClass,
          date: selectedDate,
          overwrite: true,
          entries: classStudents.map((s) => ({
            studentId: s.id,
            status: draftStatuses[s.id] || 'PRESENT',
            remarks: draftRemarks[s.id] || undefined,
          })),
        }),
      });
      showToast(`Attendance saved for ${selectedDate}.`, 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save attendance', 'error');
    } finally {
      setSaving(false);
    }
  };

  const summaryByDate = useMemo(() => {
    const dates = Array.from(new Set(records.map((r) => r.date))).sort().slice(-7);
    return dates.map((dt) => {
      const dayRows = records.filter((r) => r.date === dt);
      return {
        date: dt.slice(5),
        present: dayRows.filter((r) => r.status === 'PRESENT').length,
        late: dayRows.filter((r) => r.status === 'LATE').length,
        absent: dayRows.filter((r) => r.status === 'ABSENT').length,
      };
    });
  }, [records]);

  const studentPercentages = useMemo(() => {
    return classStudents.map((stu) => {
      const stuRecs = records.filter((r) => r.studentId === stu.id);
      const attended = stuRecs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
      const pct = stuRecs.length ? Math.round((attended / stuRecs.length) * 100) : 100;
      return { student: stu, total: stuRecs.length, attended, pct };
    });
  }, [classStudents, records]);

  if (loading) return <SkeletonRows count={5} />;

  return (
    <div className="space-y-6">
      {canMark && (
        <GlassCard className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}-{c.section} (Sem {c.semester})
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => markAll('PRESENT')}>
                Mark All Present
              </Button>
              <Button size="sm" onClick={handleSaveBulk} disabled={saving || classStudents.length === 0}>
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Session Attendance'}
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Roll No</th>
                  <th className="py-2.5 px-3">Session Status</th>
                  <th className="py-2.5 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {classStudents.map((stu) => (
                  <tr key={stu.id}>
                    <td className="py-2.5 px-3 font-medium text-white">{stu.fullName}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-400">{stu.rollNumber}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as AttendanceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDraftStatuses((prev) => ({ ...prev, [stu.id]: st }))}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                              draftStatuses[stu.id] === st
                                ? st === 'PRESENT'
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : st === 'ABSENT'
                                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                                  : st === 'LATE'
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                  : 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={draftRemarks[stu.id] || ''}
                        onChange={(e) => setDraftRemarks((prev) => ({ ...prev, [stu.id]: e.target.value }))}
                        placeholder="Optional note"
                        className="w-full rounded-lg bg-slate-950/60 border border-white/10 px-2.5 py-1 text-xs text-white"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CalendarCheck className="w-4 h-4 text-cyan-300" />
            <span>Attendance Distribution (Recent Sessions)</span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summaryByDate}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                <Bar dataKey="present" name="Present" stackId="a" fill="#10B981" />
                <Bar dataKey="late" name="Late" stackId="a" fill="#F59E0B" />
                <Bar dataKey="absent" name="Absent" stackId="a" fill="#F43F5E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <h3 className="font-display text-sm font-semibold text-white">Cumulative Attendance Percentages</h3>
          <div className="divide-y divide-white/5 max-h-60 overflow-y-auto">
            {studentPercentages.map((row) => (
              <div key={row.student.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium text-white">{row.student.fullName}</div>
                  <div className="text-xs text-slate-400 font-mono">
                    {row.attended} / {row.total} sessions
                  </div>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    row.pct >= 75 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {row.pct}%
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Attendance History Log */}
      <GlassCard className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">Recent Attendance History</h3>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Student</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {records.slice(0, 20).map((r) => {
                const stu = students.find((s) => s.id === r.studentId);
                return (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-mono text-slate-300">{r.date}</td>
                    <td className="py-2 px-3 text-white">{stu?.fullName || r.studentId}</td>
                    <td className="py-2 px-3"><StatusText status={r.status} /></td>
                    <td className="py-2 px-3 text-slate-400">{r.remarks || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
