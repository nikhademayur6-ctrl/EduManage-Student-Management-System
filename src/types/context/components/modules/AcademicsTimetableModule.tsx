import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Clock, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, EmptyState, GlassCard, Input, Modal, Select, SkeletonRows } from '../ui/Primitives';
import type {
  AcademicYear,
  ClassRoom,
  Course,
  Department,
  Subject,
  Teacher,
  TimetableSlot,
} from '../../types/edumanage';

export function AcademicsModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.roleName === 'ADMIN';

  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'departments' | 'courses' | 'classes' | 'subjects'>('classes');
  const [modalOpen, setModalOpen] = useState(false);

  const [deptForm, setDeptForm] = useState({ code: '', name: '', headName: '', description: '' });
  const [courseForm, setCourseForm] = useState({ code: '', name: '', credits: 120, duration: '4 Years', departmentId: '' });
  const [classForm, setClassForm] = useState({ name: '', section: 'A', semester: 1, roomNumber: '', capacity: 40, departmentId: '', courseId: '', academicYearId: '', classTeacherId: '' });
  const [subForm, setSubForm] = useState({ code: '', name: '', credits: 4, courseId: '', teacherId: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/academics');
      setDepartments(res.departments);
      setCourses(res.courses);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setTeachers(res.teachers);
      setAcademicYears(res.academicYears);
      setCounts(res.studentsCountByClass || {});
      if (res.departments[0]) {
        setCourseForm((f) => ({ ...f, departmentId: f.departmentId || res.departments[0].id }));
        setClassForm((f) => ({
          ...f,
          departmentId: f.departmentId || res.departments[0].id,
          courseId: f.courseId || res.courses[0]?.id || '',
          academicYearId: f.academicYearId || res.academicYears[0]?.id || '',
        }));
      }
      if (res.courses[0]) setSubForm((f) => ({ ...f, courseId: f.courseId || res.courses[0].id }));
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (tab === 'departments') await apiFetch('/api/departments', { method: 'POST', body: JSON.stringify(deptForm) });
      if (tab === 'courses') await apiFetch('/api/courses', { method: 'POST', body: JSON.stringify(courseForm) });
      if (tab === 'classes') await apiFetch('/api/classes', { method: 'POST', body: JSON.stringify(classForm) });
      if (tab === 'subjects') await apiFetch('/api/subjects', { method: 'POST', body: JSON.stringify(subForm) });
      showToast('Academic record saved.', 'success');
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create item', 'error');
    }
  };

  if (loading) return <SkeletonRows count={5} />;

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/70 border border-white/10">
          {(['classes', 'courses', 'departments', 'subjects'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                tab === t ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {isAdmin && (
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Add {tab.slice(0, -1)}
          </Button>
        )}
      </GlassCard>

      {tab === 'classes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {classes.map((c) => {
            const dept = departments.find((d) => d.id === c.departmentId);
            const tch = teachers.find((t) => t.id === c.classTeacherId);
            return (
              <GlassCard key={c.id} className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-mono text-cyan-300">{dept?.code || 'DEPT'} · Sem {c.semester}</div>
                    <h3 className="font-display text-lg font-bold text-white">{c.name}-{c.section}</h3>
                  </div>
                  <span className="font-mono text-xs text-slate-300">{counts[c.id] || 0} / {c.capacity}</span>
                </div>
                <div className="text-xs text-slate-400 space-y-1 border-t border-white/10 pt-3">
                  <div>Room: <span className="text-slate-200">{c.roomNumber}</span></div>
                  <div>Class Teacher: <span className="text-slate-200">{tch?.fullName || 'Unassigned'}</span></div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {tab === 'courses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {courses.map((c) => {
            const dept = departments.find((d) => d.id === c.departmentId);
            return (
              <GlassCard key={c.id} className="space-y-2">
                <div className="text-xs font-mono text-cyan-300">{c.code} · {dept?.name}</div>
                <h3 className="font-display text-lg font-semibold text-white">{c.name}</h3>
                <div className="text-xs text-slate-400 font-mono">{c.credits} Credits · {c.duration}</div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {departments.map((d) => (
            <GlassCard key={d.id} className="space-y-2">
              <div className="text-xs font-mono text-cyan-300">{d.code}</div>
              <h3 className="font-display text-lg font-semibold text-white">{d.name}</h3>
              <p className="text-xs text-slate-400">{d.description}</p>
              <div className="text-xs text-slate-300 pt-2 border-t border-white/10">Head: {d.headName}</div>
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'subjects' && (
        <GlassCard className="p-0 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Subject Name</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Assigned Faculty</th>
                <th className="px-4 py-3 text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {subjects.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300">{s.code}</td>
                  <td className="px-4 py-3 font-medium text-white">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{courses.find((c) => c.id === s.courseId)?.name || s.courseId}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{teachers.find((t) => t.id === s.teacherId)?.fullName || 'Unassigned'}</td>
                  <td className="px-4 py-3 text-right font-mono">{s.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`Add ${tab.slice(0, -1)}`}>
        <form onSubmit={handleCreate} className="space-y-4">
          {tab === 'departments' && (
            <>
              <Input label="Code" required value={deptForm.code} onChange={(e) => setDeptForm((f) => ({ ...f, code: e.target.value }))} placeholder="MECH" />
              <Input label="Department Name" required value={deptForm.name} onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))} />
              <Input label="Department Head" required value={deptForm.headName} onChange={(e) => setDeptForm((f) => ({ ...f, headName: e.target.value }))} />
              <Input label="Description" value={deptForm.description} onChange={(e) => setDeptForm((f) => ({ ...f, description: e.target.value }))} />
            </>
          )}
          {tab === 'courses' && (
            <>
              <Input label="Course Code" required value={courseForm.code} onChange={(e) => setCourseForm((f) => ({ ...f, code: e.target.value }))} />
              <Input label="Course Name" required value={courseForm.name} onChange={(e) => setCourseForm((f) => ({ ...f, name: e.target.value }))} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Credits" type="number" required value={courseForm.credits} onChange={(e) => setCourseForm((f) => ({ ...f, credits: Number(e.target.value) }))} />
                <Input label="Duration" required value={courseForm.duration} onChange={(e) => setCourseForm((f) => ({ ...f, duration: e.target.value }))} />
              </div>
              <Select label="Department" value={courseForm.departmentId} onChange={(e) => setCourseForm((f) => ({ ...f, departmentId: e.target.value }))}>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </>
          )}
          {tab === 'classes' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Class Name" required value={classForm.name} onChange={(e) => setClassForm((f) => ({ ...f, name: e.target.value }))} placeholder="CSE-4" />
                <Input label="Section" required value={classForm.section} onChange={(e) => setClassForm((f) => ({ ...f, section: e.target.value }))} />
                <Input label="Semester" type="number" required value={classForm.semester} onChange={(e) => setClassForm((f) => ({ ...f, semester: Number(e.target.value) }))} />
                <Input label="Room Number" required value={classForm.roomNumber} onChange={(e) => setClassForm((f) => ({ ...f, roomNumber: e.target.value }))} />
              </div>
              <Select label="Department" value={classForm.departmentId} onChange={(e) => setClassForm((f) => ({ ...f, departmentId: e.target.value }))}>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
              <Select label="Course" value={classForm.courseId} onChange={(e) => setClassForm((f) => ({ ...f, courseId: e.target.value }))}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select label="Academic Year" value={classForm.academicYearId} onChange={(e) => setClassForm((f) => ({ ...f, academicYearId: e.target.value }))}>
                {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </Select>
            </>
          )}
          {tab === 'subjects' && (
            <>
              <Input label="Subject Code" required value={subForm.code} onChange={(e) => setSubForm((f) => ({ ...f, code: e.target.value }))} />
              <Input label="Subject Name" required value={subForm.name} onChange={(e) => setSubForm((f) => ({ ...f, name: e.target.value }))} />
              <Select label="Course" value={subForm.courseId} onChange={(e) => setSubForm((f) => ({ ...f, courseId: e.target.value }))}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select label="Teacher" value={subForm.teacherId} onChange={(e) => setSubForm((f) => ({ ...f, teacherId: e.target.value }))}>
                <option value="">Unassigned</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </Select>
            </>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function TimetableModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.roleName === 'ADMIN';

  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    dayOfWeek: 'Monday' as TimetableSlot['dayOfWeek'],
    startTime: '09:00',
    endTime: '10:00',
    room: 'Tech Block 301',
    classId: '',
    subjectId: '',
    teacherId: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        slots: TimetableSlot[];
        classes: ClassRoom[];
        subjects: Subject[];
        teachers: Teacher[];
      }>('/api/timetable');
      setSlots(res.slots);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setTeachers(res.teachers);
      if (res.classes[0]) {
        setForm((f) => ({
          ...f,
          classId: f.classId || res.classes[0].id,
          subjectId: f.subjectId || res.subjects[0]?.id || '',
          teacherId: f.teacherId || res.teachers[0]?.id || '',
        }));
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/timetable', { method: 'POST', body: JSON.stringify(form) });
      showToast('Timetable session scheduled.', 'success');
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflict detected', 'error');
    }
  };

  const handleDeleteSlot = async (id: string) => {
    try {
      await apiFetch(`/api/timetable/${id}`, { method: 'DELETE' });
      showToast('Slot removed.', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  if (loading) return <SkeletonRows count={5} />;

  const visibleSlots = slots.filter((s) => !filterClass || s.classId === filterClass);

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Clock className="w-4 h-4 text-cyan-300" />
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
          >
            <option value="">All Classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
          </select>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Schedule Session
          </Button>
        )}
      </GlassCard>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {DAYS.map((day) => {
          const daySlots = visibleSlots
            .filter((s) => s.dayOfWeek === day)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          return (
            <GlassCard key={day} className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="font-display text-sm font-semibold text-white">{day}</h3>
                <span className="text-xs font-mono text-slate-400">{daySlots.length} slots</span>
              </div>
              {daySlots.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No sessions scheduled.</p>
              ) : (
                <div className="space-y-2.5">
                  {daySlots.map((slot) => {
                    const sub = subjects.find((s) => s.id === slot.subjectId);
                    const tch = teachers.find((t) => t.id === slot.teacherId);
                    const cls = classes.find((c) => c.id === slot.classId);
                    return (
                      <div key={slot.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-cyan-300 font-semibold tabular-nums">
                            {slot.startTime} – {slot.endTime}
                          </span>
                          {isAdmin && (
                            <button onClick={() => handleDeleteSlot(slot.id)} className="text-slate-500 hover:text-rose-400">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="font-medium text-white text-sm">{sub ? `${sub.code} · ${sub.name}` : slot.subjectId}</div>
                        <div className="text-slate-400">
                          {cls ? `${cls.name}-${cls.section}` : ''} · {tch?.fullName || 'Faculty'} · {slot.room}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Timetable Session">
        <form onSubmit={handleAddSlot} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Day of Week" value={form.dayOfWeek} onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: e.target.value as any }))}>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
            <Input label="Classroom" required value={form.room} onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))} />
            <Input label="Start Time" type="time" required value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} />
            <Input label="End Time" type="time" required value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
            <Select label="Class" value={form.classId} onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
            </Select>
            <Select label="Subject" value={form.subjectId} onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value }))}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </Select>
          </div>
          <Select label="Instructor" value={form.teacherId} onChange={(e) => setForm((f) => ({ ...f, teacherId: e.target.value }))}>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </Select>
          <p className="text-xs text-slate-400">
            Automatic conflict detection blocks overlapping teacher, classroom, and class schedules.
          </p>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit"><BookOpen className="w-4 h-4" /> Save Slot</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
