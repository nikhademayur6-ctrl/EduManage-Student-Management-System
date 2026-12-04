import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Plus, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  EmptyState,
  GlassCard,
  Input,
  Modal,
  Select,
  SkeletonRows,
  StatusText,
  Textarea,
} from '../ui/Primitives';
import type { Assignment, AssignmentSubmission, ClassRoom, Student, Subject } from '../../types/edumanage';

export function AssignmentsModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canCreate = user?.roleName === 'ADMIN' || user?.roleName === 'TEACHER';

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [submitModal, setSubmitModal] = useState<Assignment | null>(null);
  const [gradeModal, setGradeModal] = useState<AssignmentSubmission | null>(null);

  const [asgForm, setAsgForm] = useState({
    title: '',
    description: '',
    dueDate: new Date().toISOString().slice(0, 10),
    maxScore: 100,
    classId: '',
    subjectId: '',
    attachmentName: '',
  });
  const [subForm, setSubForm] = useState({ content: '', fileName: '' });
  const [gradeForm, setGradeForm] = useState({ score: 90, feedback: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        assignments: Assignment[];
        submissions: AssignmentSubmission[];
        classes: ClassRoom[];
        subjects: Subject[];
        students: Student[];
      }>('/api/assignments');
      setAssignments(res.assignments);
      setSubmissions(res.submissions);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setStudents(res.students);
      if (res.classes[0]) {
        setAsgForm((f) => ({
          ...f,
          classId: f.classId || res.classes[0].id,
          subjectId: f.subjectId || res.subjects[0]?.id || '',
        }));
      }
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
      await apiFetch('/api/assignments', { method: 'POST', body: JSON.stringify(asgForm) });
      showToast('Assignment published to class.', 'success');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Creation failed', 'error');
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModal) return;
    try {
      await apiFetch(`/api/assignments/${submitModal.id}/submit`, {
        method: 'POST',
        body: JSON.stringify(subForm),
      });
      showToast('Assignment submitted.', 'success');
      setSubmitModal(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeModal) return;
    try {
      await apiFetch(`/api/assignments/submissions/${gradeModal.id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify(gradeForm),
      });
      showToast('Submission graded and student notified.', 'success');
      setGradeModal(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grading failed', 'error');
    }
  };

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <GlassCard className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
          <ClipboardList className="w-4 h-4 text-cyan-300" />
          <span>Coursework &amp; Assignments ({assignments.length})</span>
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" /> Create Assignment
          </Button>
        )}
      </GlassCard>

      {assignments.length === 0 ? (
        <EmptyState title="No Assignments" description="No assignments have been posted yet." />
      ) : (
        <div className="space-y-4">
          {assignments.map((asg) => {
            const sub = subjects.find((s) => s.id === asg.subjectId);
            const cls = classes.find((c) => c.id === asg.classId);
            const asgSubmissions = submissions.filter((s) => s.assignmentId === asg.id);
            const mySub = user?.roleName === 'STUDENT' ? asgSubmissions[0] : undefined;

            return (
              <GlassCard key={asg.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-cyan-300">
                      {sub?.code} · {cls ? `${cls.name}-${cls.section}` : ''} · Max {asg.maxScore} pts
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white">{asg.title}</h3>
                    <p className="text-sm text-slate-300">{asg.description}</p>
                    {asg.attachmentName && (
                      <div className="text-xs text-indigo-300 font-mono pt-1">Attachment: {asg.attachmentName}</div>
                    )}
                  </div>
                  <div className="shrink-0 text-right space-y-2">
                    <div className="text-xs font-mono text-amber-300">Due {asg.dueDate}</div>
                    {user?.roleName === 'STUDENT' && (
                      <Button
                        size="sm"
                        variant={mySub ? 'secondary' : 'primary'}
                        onClick={() => {
                          setSubForm({ content: mySub?.content || '', fileName: mySub?.fileName || '' });
                          setSubmitModal(asg);
                        }}
                      >
                        <Send className="w-3.5 h-3.5" /> {mySub ? 'Update Submission' : 'Submit Work'}
                      </Button>
                    )}
                  </div>
                </div>

                {user?.roleName === 'STUDENT' && mySub && (
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-slate-400">Your Submission:</span>{' '}
                      <span className="text-white">{mySub.content}</span>
                      {mySub.feedback && <div className="text-emerald-300 mt-1">Teacher Feedback: {mySub.feedback}</div>}
                    </div>
                    <div className="flex items-center gap-3">
                      {mySub.score !== undefined && (
                        <span className="font-mono font-bold text-cyan-300">{mySub.score} / {asg.maxScore}</span>
                      )}
                      <StatusText status={mySub.status} />
                    </div>
                  </div>
                )}

                {canCreate && (
                  <div className="border-t border-white/10 pt-3 space-y-2">
                    <div className="text-xs font-medium text-slate-400">
                      Student Submissions ({asgSubmissions.length})
                    </div>
                    {asgSubmissions.length === 0 ? (
                      <p className="text-xs text-slate-500">No submissions received yet.</p>
                    ) : (
                      <div className="divide-y divide-white/5">
                        {asgSubmissions.map((sm) => {
                          const stu = students.find((s) => s.id === sm.studentId);
                          return (
                            <div key={sm.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                              <div>
                                <div className="font-medium text-white">{stu?.fullName || sm.studentId}</div>
                                <div className="text-slate-400">{sm.content}</div>
                              </div>
                              <div className="flex items-center gap-3">
                                {sm.score !== undefined && (
                                  <span className="font-mono text-emerald-300 font-bold">{sm.score}/{asg.maxScore}</span>
                                )}
                                <StatusText status={sm.status} />
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setGradeForm({ score: sm.score ?? asg.maxScore, feedback: sm.feedback || '' });
                                    setGradeModal(sm);
                                  }}
                                >
                                  Grade
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Assignment">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Assignment Title" required value={asgForm.title} onChange={(e) => setAsgForm((f) => ({ ...f, title: e.target.value }))} />
          <Textarea label="Instructions" rows={3} required value={asgForm.description} onChange={(e) => setAsgForm((f) => ({ ...f, description: e.target.value }))} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Class" value={asgForm.classId} onChange={(e) => setAsgForm((f) => ({ ...f, classId: e.target.value }))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
            </Select>
            <Select label="Subject" value={asgForm.subjectId} onChange={(e) => setAsgForm((f) => ({ ...f, subjectId: e.target.value }))}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </Select>
            <Input label="Due Date" type="date" required value={asgForm.dueDate} onChange={(e) => setAsgForm((f) => ({ ...f, dueDate: e.target.value }))} />
            <Input label="Max Score" type="number" required value={asgForm.maxScore} onChange={(e) => setAsgForm((f) => ({ ...f, maxScore: Number(e.target.value) }))} />
          </div>
          <Input label="Attachment Document Name (optional)" value={asgForm.attachmentName} onChange={(e) => setAsgForm((f) => ({ ...f, attachmentName: e.target.value }))} placeholder="Lab_Instructions.pdf" />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Publish Assignment</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(submitModal)} onClose={() => setSubmitModal(null)} title={`Submit: ${submitModal?.title || ''}`}>
        <form onSubmit={handleStudentSubmit} className="space-y-4">
          <Textarea label="Submission Summary / Solution Notes" rows={4} required value={subForm.content} onChange={(e) => setSubForm((f) => ({ ...f, content: e.target.value }))} />
          <Input label="Attached File Name (e.g. assignment_solution.pdf)" value={subForm.fileName} onChange={(e) => setSubForm((f) => ({ ...f, fileName: e.target.value }))} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setSubmitModal(null)}>Cancel</Button>
            <Button type="submit">Submit Work</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(gradeModal)} onClose={() => setGradeModal(null)} title="Grade Submission">
        <form onSubmit={handleGradeSubmit} className="space-y-4">
          <Input label="Score" type="number" step="0.5" required value={gradeForm.score} onChange={(e) => setGradeForm((f) => ({ ...f, score: Number(e.target.value) }))} />
          <Textarea label="Teacher Feedback" rows={3} value={gradeForm.feedback} onChange={(e) => setGradeForm((f) => ({ ...f, feedback: e.target.value }))} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setGradeModal(null)}>Cancel</Button>
            <Button type="submit">Save Grade</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
