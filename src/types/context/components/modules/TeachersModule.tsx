import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  GlassCard,
  Input,
  Modal,
  Select,
  SkeletonRows,
  StatusText,
} from '../ui/Primitives';
import type { ClassRoom, Department, Subject, Teacher } from '../../types/edumanage';

interface EnrichedTeacher extends Teacher {
  subjects: Subject[];
  classes: ClassRoom[];
  timetableCount: number;
}

export function TeachersModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.roleName === 'ADMIN';

  const [teachers, setTeachers] = useState<EnrichedTeacher[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EnrichedTeacher | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnrichedTeacher | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    contactNumber: '',
    qualification: '',
    departmentId: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    employmentStatus: 'ACTIVE' as 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED',
    photoUrl: '',
    assignedSubjectIds: [] as string[],
    assignedClassIds: [] as string[],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        teachers: EnrichedTeacher[];
        departments: Department[];
        subjects: Subject[];
        classes: ClassRoom[];
      }>('/api/teachers');
      setTeachers(res.teachers);
      setDepartments(res.departments);
      setSubjects(res.subjects);
      setClasses(res.classes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load faculty', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter(
      (t) =>
        (!q ||
          t.fullName.toLowerCase().includes(q) ||
          t.teacherCode.toLowerCase().includes(q) ||
          t.qualification.toLowerCase().includes(q)) &&
        (!filterDept || t.departmentId === filterDept)
    );
  }, [teachers, search, filterDept]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      email: '',
      contactNumber: '+1 (555) 210-3300',
      qualification: 'Ph.D.',
      departmentId: departments[0]?.id || '',
      joiningDate: new Date().toISOString().slice(0, 10),
      employmentStatus: 'ACTIVE',
      photoUrl: '',
      assignedSubjectIds: [],
      assignedClassIds: [],
    });
    setModalOpen(true);
  };

  const openEdit = (t: EnrichedTeacher) => {
    setEditing(t);
    setForm({
      fullName: t.fullName,
      email: t.email,
      contactNumber: t.contactNumber,
      qualification: t.qualification,
      departmentId: t.departmentId,
      joiningDate: t.joiningDate,
      employmentStatus: t.employmentStatus,
      photoUrl: t.photoUrl || '',
      assignedSubjectIds: t.subjects.map((s) => s.id),
      assignedClassIds: t.classes.map((c) => c.id),
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      showToast('Photo must be under 1.8 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setForm((f) => ({ ...f, photoUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const toggleArr = (key: 'assignedSubjectIds' | 'assignedClassIds', id: string) => {
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/teachers/${editing.id}`, { method: 'PATCH', body: JSON.stringify(form) });
        showToast('Teacher profile updated.', 'success');
      } else {
        await apiFetch('/api/teachers', { method: 'POST', body: JSON.stringify(form) });
        showToast('Faculty member added.', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/teachers/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Teacher removed.', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search faculty by name, ID, qualification..."
              className="w-full rounded-xl bg-slate-950/70 border border-white/10 pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-sm text-slate-200"
          >
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-4 h-4" /> Add Teacher
          </Button>
        )}
      </GlassCard>

      {loading ? (
        <SkeletonRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No Faculty Found" description="Adjust filters or add a new faculty member." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((t) => {
            const dept = departments.find((d) => d.id === t.departmentId);
            return (
              <GlassCard key={t.id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {t.photoUrl ? (
                      <img src={t.photoUrl} alt={t.fullName} className="w-12 h-12 rounded-xl object-cover" />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center font-bold text-cyan-200">
                        {t.fullName.charAt(0)}
                      </div>
                    )}
                    <div>
                      <h3 className="font-display font-semibold text-white">{t.fullName}</h3>
                      <div className="text-xs text-slate-400 font-mono">
                        {t.teacherCode} · {dept?.code || 'Faculty'}
                      </div>
                    </div>
                  </div>
                  <StatusText status={t.employmentStatus} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 border-t border-white/10 pt-3">
                  <div><span className="text-slate-500">Qualification:</span> {t.qualification}</div>
                  <div><span className="text-slate-500">Contact:</span> {t.contactNumber}</div>
                  <div><span className="text-slate-500">Subjects:</span> {t.subjects.map((s) => s.code).join(', ') || 'None'}</div>
                  <div><span className="text-slate-500">Classes:</span> {t.classes.map((c) => `${c.name}-${c.section}`).join(', ') || 'None'}</div>
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <Button size="sm" variant="secondary" onClick={() => openEdit(t)}>
                      <Pencil className="w-3.5 h-3.5" /> Manage
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(t)}>
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    </Button>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Faculty Profile' : 'Add Faculty Member'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            {form.photoUrl && <img src={form.photoUrl} alt="Preview" className="w-12 h-12 rounded-xl object-cover" />}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload Photograph
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full Name" required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
            <Input label="Email" type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <Input label="Contact Number" required value={form.contactNumber} onChange={(e) => setForm((f) => ({ ...f, contactNumber: e.target.value }))} />
            <Input label="Qualification" required value={form.qualification} onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))} />
            <Select label="Department" value={form.departmentId} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Select label="Employment Status" value={form.employmentStatus} onChange={(e) => setForm((f) => ({ ...f, employmentStatus: e.target.value as any }))}>
              <option value="ACTIVE">Active</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="RESIGNED">Resigned</option>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Assign Subjects</div>
            <div className="flex flex-wrap gap-2">
              {subjects.map((sub) => (
                <button
                  type="button"
                  key={sub.id}
                  onClick={() => toggleArr('assignedSubjectIds', sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                    form.assignedSubjectIds.includes(sub.id)
                      ? 'bg-indigo-500/25 border-indigo-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {sub.code} · {sub.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Assign Homeroom Classes</div>
            <div className="flex flex-wrap gap-2">
              {classes.map((cls) => (
                <button
                  type="button"
                  key={cls.id}
                  onClick={() => toggleArr('assignedClassIds', cls.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                    form.assignedClassIds.includes(cls.id)
                      ? 'bg-cyan-500/25 border-cyan-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {cls.name}-{cls.section}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Profile' : 'Add Teacher'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Faculty Member"
        message={`Remove ${deleteTarget?.fullName} from faculty records?`}
        confirmLabel="Remove"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
