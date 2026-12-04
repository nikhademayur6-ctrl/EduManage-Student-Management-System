import React, { useCallback, useEffect, useState } from 'react';
import { Award, Download, FileSpreadsheet, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { downloadReportCardPdf, exportToCsv } from '../../lib/utils';
import {
  Button,
  EmptyState,
  GlassCard,
  Input,
  Modal,
  Select,
  SkeletonRows,
  StatusText,
} from '../ui/Primitives';
import type {
  ClassRoom,
  Examination,
  ExamResult,
  GradingRule,
  Student,
  Subject,
} from '../../types/edumanage';

export function ExamsResultsModule({ defaultTab = 'exams' }: { defaultTab?: 'exams' | 'results' }) {
  const { user, settings, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.roleName === 'ADMIN' || user?.roleName === 'TEACHER';

  const [tab, setTab] = useState<'exams' | 'results'>(defaultTab);
  const [exams, setExams] = useState<Examination[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [gradingScale, setGradingScale] = useState<GradingRule[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [marksModal, setMarksModal] = useState<{ exam: Examination; examSubjectId: string } | null>(null);
  const [marksDraft, setMarksDraft] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [publishOnSave, setPublishOnSave] = useState(true);

  const [examForm, setExamForm] = useState({
    title: '',
    examType: 'Mid-Term',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    classId: '',
    subjectId: '',
    maxMarks: 100,
    passMarks: 40,
  });

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        examinations: Examination[];
        results: ExamResult[];
        classes: ClassRoom[];
        subjects: Subject[];
        students: Student[];
        gradingScale: GradingRule[];
      }>('/api/examinations');
      setExams(res.examinations);
      setResults(res.results);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setStudents(res.students);
      setGradingScale(res.gradingScale);
      if (res.classes[0] && !examForm.classId) {
        setExamForm((f) => ({ ...f, classId: res.classes[0].id }));
      }
      if (res.subjects[0] && !examForm.subjectId) {
        setExamForm((f) => ({ ...f, subjectId: res.subjects[0].id }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load examinations', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cls = classes.find((c) => c.id === examForm.classId);
      await apiFetch('/api/examinations', {
        method: 'POST',
        body: JSON.stringify({
          title: examForm.title,
          examType: examForm.examType,
          startDate: examForm.startDate,
          endDate: examForm.endDate,
          classId: examForm.classId,
          academicYearId: cls?.academicYearId || 'ay_2026',
          subjects: [
            {
              subjectId: examForm.subjectId,
              examDate: examForm.startDate,
              maxMarks: Number(examForm.maxMarks),
              passMarks: Number(examForm.passMarks),
            },
          ],
        }),
      });
      showToast('Examination created.', 'success');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create exam', 'error');
    }
  };

  const openMarksEntry = (exam: Examination, examSubjectId: string) => {
    const classStudents = students.filter((s) => s.classId === exam.classId);
    const draft: Record<string, { marks: string; remarks: string }> = {};
    classStudents.forEach((stu) => {
      const existing = results.find((r) => r.examSubjectId === examSubjectId && r.studentId === stu.id);
      draft[stu.id] = {
        marks: existing ? String(existing.marksObtained) : '',
        remarks: existing?.remarks || '',
      };
    });
    setMarksDraft(draft);
    setMarksModal({ exam, examSubjectId });
  };

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marksModal) return;
    const entries = Object.entries(marksDraft)
      .filter(([, val]) => val.marks !== '')
      .map(([studentId, val]) => ({
        studentId,
        marksObtained: Number(val.marks),
        remarks: val.remarks || undefined,
      }));
    if (entries.length === 0) {
      showToast('Enter marks for at least one student.', 'error');
      return;
    }
    try {
      await apiFetch(`/api/examinations/${marksModal.exam.id}/marks`, {
        method: 'POST',
        body: JSON.stringify({
          examSubjectId: marksModal.examSubjectId,
          publish: publishOnSave,
          marks: entries,
        }),
      });
      showToast('Marks recorded and grades computed automatically.', 'success');
      setMarksModal(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save marks', 'error');
    }
  };

  const handleExportResults = () => {
    exportToCsv(
      'edumanage_exam_results.csv',
      ['Student', 'Student Code', 'Examination', 'Subject', 'Marks', 'Max Marks', 'Percentage', 'Grade', 'Status'],
      results.map((r) => {
        const stu = students.find((s) => s.id === r.studentId);
        const ex = exams.find((e) => e.id === r.examinationId);
        const sub = subjects.find((s) => s.id === r.subjectId);
        return [
          stu?.fullName || r.studentId,
          stu?.studentCode || '',
          ex?.title || r.examinationId,
          sub ? `${sub.code} ${sub.name}` : r.subjectId,
          r.marksObtained,
          r.maxMarks,
          `${r.percentage}%`,
          r.grade,
          r.passed ? 'PASS' : 'FAIL',
        ];
      })
    );
    showToast('Results exported to CSV.', 'success');
  };

  if (loading) return <SkeletonRows count={5} />;

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/70 border border-white/10">
          <button
            onClick={() => setTab('exams')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'exams' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Examinations
          </button>
          <button
            onClick={() => setTab('results')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'results' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Results &amp; Report Cards
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleExportResults}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          {canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Create Examination
            </Button>
          )}
        </div>
      </GlassCard>

      {tab === 'exams' ? (
        exams.length === 0 ? (
          <EmptyState title="No Examinations Scheduled" description="Create an examination to assign subjects and record marks." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {exams.map((ex) => {
              const cls = classes.find((c) => c.id === ex.classId);
              return (
                <GlassCard key={ex.id} className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-cyan-300 font-mono">{ex.examType} · {cls ? `${cls.name}-${cls.section}` : ex.classId}</div>
                      <h3 className="font-display text-lg font-semibold text-white mt-0.5">{ex.title}</h3>
                      <p className="text-xs text-slate-400 font-mono mt-1">{ex.startDate} to {ex.endDate}</p>
                    </div>
                    <StatusText status={ex.status} />
                  </div>

                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <div className="text-xs font-medium text-slate-400">Exam Subjects</div>
                    {ex.subjects.map((es) => {
                      const sub = subjects.find((s) => s.id === es.subjectId);
                      return (
                        <div key={es.id} className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-white/[0.03] border border-white/5 text-xs">
                          <div>
                            <span className="font-medium text-white">{sub ? `${sub.code} — ${sub.name}` : es.subjectId}</span>
                            <div className="text-slate-400 font-mono mt-0.5">
                              Date {es.examDate} · Max {es.maxMarks} · Pass {es.passMarks}
                            </div>
                          </div>
                          {canManage && (
                            <Button size="sm" variant="secondary" onClick={() => openMarksEntry(ex, es.id)}>
                              Enter Marks
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </GlassCard>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          <GlassCard className="p-0 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Award className="w-4 h-4 text-cyan-300" />
                <span>Examination Results Ledger</span>
              </div>
              <div className="text-xs text-slate-400 font-mono">
                Grading Scale: {gradingScale.map((g) => `${g.grade} ≥${g.minPercentage}%`).join(' · ')}
              </div>
            </div>
            {results.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">No published examination results available yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] text-xs text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Examination</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3 text-right">Marks</th>
                      <th className="px-4 py-3 text-right">%</th>
                      <th className="px-4 py-3">Grade</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {results.map((r) => {
                      const stu = students.find((s) => s.id === r.studentId);
                      const ex = exams.find((e) => e.id === r.examinationId);
                      const sub = subjects.find((s) => s.id === r.subjectId);
                      return (
                        <tr key={r.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-medium text-white">{stu?.fullName || r.studentId}</td>
                          <td className="px-4 py-3 text-xs text-slate-300">{ex?.title || r.examinationId}</td>
                          <td className="px-4 py-3 text-xs text-slate-300">{sub ? `${sub.code} ${sub.name}` : r.subjectId}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{r.marksObtained} / {r.maxMarks}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{r.percentage}%</td>
                          <td className="px-4 py-3 font-mono font-bold text-white">{r.grade}</td>
                          <td className="px-4 py-3"><StatusText status={r.passed ? 'PASS' : 'FAIL'} /></td>
                          <td className="px-4 py-3 text-right">
                            {stu && ex && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const stuRes = results.filter((x) => x.studentId === stu.id && x.examinationId === ex.id);
                                  downloadReportCardPdf(settings?.institutionName || 'EduManage', stu, ex.title, stuRes, subjects);
                                }}
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" /> PDF
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {/* Create Exam Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Examination">
        <form onSubmit={handleCreateExam} className="space-y-4">
          <Input label="Examination Title" required value={examForm.title} onChange={(e) => setExamForm((f) => ({ ...f, title: e.target.value }))} placeholder="Spring 2027 Finals" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Exam Type" value={examForm.examType} onChange={(e) => setExamForm((f) => ({ ...f, examType: e.target.value }))}>
              <option value="Mid-Term">Mid-Term</option>
              <option value="Final">Final</option>
              <option value="Unit Test">Unit Test</option>
              <option value="Practical">Practical</option>
            </Select>
            <Select label="Class" value={examForm.classId} onChange={(e) => setExamForm((f) => ({ ...f, classId: e.target.value }))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
            </Select>
            <Input label="Start Date" type="date" required value={examForm.startDate} onChange={(e) => setExamForm((f) => ({ ...f, startDate: e.target.value }))} />
            <Input label="End Date" type="date" required value={examForm.endDate} onChange={(e) => setExamForm((f) => ({ ...f, endDate: e.target.value }))} />
            <Select label="Subject" value={examForm.subjectId} onChange={(e) => setExamForm((f) => ({ ...f, subjectId: e.target.value }))}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input label="Max Marks" type="number" required value={examForm.maxMarks} onChange={(e) => setExamForm((f) => ({ ...f, maxMarks: Number(e.target.value) }))} />
              <Input label="Pass Marks" type="number" required value={examForm.passMarks} onChange={(e) => setExamForm((f) => ({ ...f, passMarks: Number(e.target.value) }))} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Examination</Button>
          </div>
        </form>
      </Modal>

      {/* Marks Entry Modal */}
      <Modal open={Boolean(marksModal)} onClose={() => setMarksModal(null)} title={`Enter Marks — ${marksModal?.exam.title || ''}`}>
        {marksModal && (
          <form onSubmit={handleSaveMarks} className="space-y-4">
            <div className="max-h-80 overflow-y-auto divide-y divide-white/10">
              {students
                .filter((s) => s.classId === marksModal.exam.classId)
                .map((stu) => (
                  <div key={stu.id} className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <div className="text-sm font-medium text-white">{stu.fullName}</div>
                      <div className="text-xs text-slate-400 font-mono">{stu.rollNumber}</div>
                    </div>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Marks"
                      value={marksDraft[stu.id]?.marks || ''}
                      onChange={(e) =>
                        setMarksDraft((d) => ({
                          ...d,
                          [stu.id]: { ...d[stu.id], marks: e.target.value },
                        }))
                      }
                    />
                    <Input
                      placeholder="Remarks (optional)"
                      value={marksDraft[stu.id]?.remarks || ''}
                      onChange={(e) =>
                        setMarksDraft((d) => ({
                          ...d,
                          [stu.id]: { ...d[stu.id], remarks: e.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={publishOnSave}
                onChange={(e) => setPublishOnSave(e.target.checked)}
                className="rounded"
              />
              Publish results immediately to Student Portal
            </label>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setMarksModal(null)}>Cancel</Button>
              <Button type="submit">Compute Grades &amp; Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
