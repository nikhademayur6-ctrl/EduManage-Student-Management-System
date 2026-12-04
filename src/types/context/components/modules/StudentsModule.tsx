import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { exportToCsv } from '../../lib/utils';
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
import type { AcademicYear, ClassRoom, Course, Department, Student } from '../../types/edumanage';

export function StudentsModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.roleName === 'ADMIN';

  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '2005-05-12',
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    address: '',
    photoUrl: '',
    admissionDate: new Date().toISOString().slice(0, 10),
    departmentId: '',
    courseId: '',
    classId: '',
    academicYearId: '',
    rollNumber: '',
    guardianName: '',
    guardianContact: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'SUSPENDED',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        students: Student[];
        departments: Department[];
        courses: Course[];
        classes: ClassRoom[];
        academicYears: AcademicYear[];
      }>('/api/students');
      setStudents(res.students);
      setDepartments(res.departments);
      setCourses(res.courses);
      setClasses(res.classes);
      setAcademicYears(res.academicYears);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchesQ =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q);
      const matchesClass = !filterClass || s.classId === filterClass;
      const matchesDept = !filterDept || s.departmentId === filterDept;
      const matchesYear = !filterYear || s.academicYearId === filterYear;
      return matchesQ && matchesClass && matchesDept && matchesYear;
    });
  }, [students, search, filterClass, filterDept, filterYear]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      email: '',
      phone: '+1 (555) 200-1000',
      dateOfBirth: '2005-05-12',
      gender: 'MALE',
      address: 'Campus Residence Hall',
      photoUrl: '',
      admissionDate: new Date().toISOString().slice(0, 10),
      departmentId: departments[0]?.id || '',
      courseId: courses[0]?.id || '',
      classId: classes[0]?.id || '',
      academicYearId: academicYears.find((y) => y.isCurrent)?.id || academicYears[0]?.id || '',
      rollNumber: `ROLL-${students.length + 11}`,
      guardianName: '',
      guardianContact: '+1 (555) 300-2000',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setForm({
      fullName: s.fullName,
      email: s.email,
      phone: s.phone,
      dateOfBirth: s.dateOfBirth,
      gender: s.gender,
      address: s.address,
      photoUrl: s.photoUrl || '',
      admissionDate: s.admissionDate,
      departmentId: s.departmentId,
      courseId: s.courseId,
      classId: s.classId,
      academicYearId: s.academicYearId,
      rollNumber: s.rollNumber,
      guardianName: s.guardianName,
      guardianContact: s.guardianContact,
      status: s.status,
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Please upload a PNG, JPEG, or WebP photograph.', 'error');
      return;
    }
    if (file.size > 1_800_000) {
      showToast('Photograph must be smaller than 1.8 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((f) => ({ ...f, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/students/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        showToast('Student record updated.', 'success');
      } else {
        await apiFetch('/api/students', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        showToast('Student enrolled successfully.', 'success');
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
      await apiFetch(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Student removed from registry.', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      'edumanage_students.csv',
      ['Student ID', 'Full Name', 'Email', 'Phone', 'Roll No', 'Class', 'Department', 'Guardian', 'Status'],
      filtered.map((s) => [
        s.studentCode,
        s.fullName,
        s.email,
        s.phone,
        s.rollNumber,
        classes.find((c) => c.id === s.classId)?.name || s.classId,
        departments.find((d) => d.id === s.departmentId)?.name || s.departmentId,
        `${s.guardianName} (${s.guardianContact})`,
        s.status,
      ])
    );
    showToast('Exported student records to CSV.', 'success');
  };

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, ID, email, roll..."
              className="w-full rounded-xl bg-slate-950/70 border border-white/10 pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-sm text-slate-200"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-sm text-slate-200"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}-{c.section}</option>
            ))}
          </select>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-sm text-slate-200"
          >
            <option value="">All Years</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          {isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="w-4 h-4" /> Add Student
            </Button>
          )}
        </div>
      </GlassCard>

      {loading ? (
        <SkeletonRows count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Students Found"
          description="Try adjusting your search query or department/class filters."
          action={isAdmin ? <Button onClick={openCreate}>Enroll First Student</Button> : undefined}
        />
      ) : (
        <GlassCard className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-white/[0.02] text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Student ID</th>
                  <th className="px-4 py-3 font-medium">Class / Roll</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Guardian</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {paginated.map((s) => {
                  const cls = classes.find((c) => c.id === s.classId);
                  const dept = departments.find((d) => d.id === s.departmentId);
                  return (
                    <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {s.photoUrl ? (
                            <img src={s.photoUrl} alt={s.fullName} className="w-8 h-8 rounded-lg object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-xs font-bold text-indigo-200">
                              {s.fullName.charAt(0)}
                            </div>
                          )}
                          <div>
                            <div className="font-medium text-white">{s.fullName}</div>
                            <div className="text-xs text-slate-400">{s.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-cyan-300 tabular-nums">{s.studentCode}</td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        <div>{cls ? `${cls.name}-${cls.section}` : s.classId}</div>
                        <div className="text-slate-500 font-mono">Roll {s.rollNumber}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">{dept?.code || s.departmentId}</td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        <div>{s.guardianName}</div>
                        <div className="text-slate-500">{s.guardianContact}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setViewing(s)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => openEdit(s)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/10"
                                title="Edit Student"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setDeleteTarget(s)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10"
                                title="Delete Student"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <span>Showing {paginated.length} of {filtered.length} students</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </Button>
              <span className="font-mono tabular-nums">{page} / {totalPages}</span>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </GlassCard>
      )}

      {/* View Modal */}
      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title="Student Academic Profile">
        {viewing && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-4 pb-4 border-b border-white/10">
              {viewing.photoUrl ? (
                <img src={viewing.photoUrl} alt={viewing.fullName} className="w-16 h-16 rounded-2xl object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-xl font-bold text-indigo-200">
                  {viewing.fullName.charAt(0)}
                </div>
              )}
              <div>
                <h4 className="font-display text-lg font-bold text-white">{viewing.fullName}</h4>
                <div className="text-xs text-cyan-300 font-mono">
                  {viewing.studentCode} · Roll {viewing.rollNumber}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-400">Email:</span> <span className="text-white">{viewing.email}</span></div>
              <div><span className="text-slate-400">Phone:</span> <span className="text-white">{viewing.phone}</span></div>
              <div><span className="text-slate-400">DOB:</span> <span className="text-white font-mono">{viewing.dateOfBirth}</span></div>
              <div><span className="text-slate-400">Gender:</span> <span className="text-white">{viewing.gender}</span></div>
              <div><span className="text-slate-400">Admission Date:</span> <span className="text-white font-mono">{viewing.admissionDate}</span></div>
              <div><span className="text-slate-400">Status:</span> <StatusText status={viewing.status} /></div>
              <div className="sm:col-span-2"><span className="text-slate-400">Address:</span> <span className="text-white">{viewing.address}</span></div>
              <div><span className="text-slate-400">Guardian:</span> <span className="text-white">{viewing.guardianName}</span></div>
              <div><span className="text-slate-400">Guardian Contact:</span> <span className="text-white">{viewing.guardianContact}</span></div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Student Record' : 'Enroll New Student'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            {form.photoUrl ? (
              <img src={form.photoUrl} alt="Preview" className="w-14 h-14 rounded-xl object-cover border border-white/10" />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-xs text-slate-400">
                Photo
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 cursor-pointer hover:bg-white/10">
              <Upload className="w-3.5 h-3.5" />
              Upload Photograph
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full Name" required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
            <Input label="Email" type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <Input label="Phone Number" required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            <Input label="Date of Birth" type="date" required value={form.dateOfBirth} onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))} />
            <Select label="Gender" value={form.gender} onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' }))}>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </Select>
            <Input label="Admission Date" type="date" required value={form.admissionDate} onChange={(e) => setForm((f) => ({ ...f, admissionDate: e.target.value }))} />
            <Select label="Department" value={form.departmentId} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Select label="Course" value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select label="Class" value={form.classId} onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
            </Select>
            <Select label="Academic Year" value={form.academicYearId} onChange={(e) => setForm((f) => ({ ...f, academicYearId: e.target.value }))}>
              {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select>
            <Input label="Roll Number" required value={form.rollNumber} onChange={(e) => setForm((f) => ({ ...f, rollNumber: e.target.value }))} />
            <Select label="Academic Status" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as any }))}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="GRADUATED">Graduated</option>
              <option value="SUSPENDED">Suspended</option>
            </Select>
            <Input label="Guardian Name" required value={form.guardianName} onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))} />
            <Input label="Guardian Contact" required value={form.guardianContact} onChange={(e) => setForm((f) => ({ ...f, guardianContact: e.target.value }))} />
          </div>
          <Input label="Residential Address" required value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Enroll Student'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Student"
        message={`Are you sure you want to permanently remove ${deleteTarget?.fullName} (${deleteTarget?.studentCode}) and their associated academic records?`}
        confirmLabel="Remove Student"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
