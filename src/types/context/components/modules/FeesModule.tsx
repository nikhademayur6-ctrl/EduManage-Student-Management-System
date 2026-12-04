import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CreditCard, Download, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { downloadFeeReceiptPdf, formatCurrency } from '../../lib/utils';
import {
  Button,
  EmptyState,
  GlassCard,
  Input,
  Modal,
  Select,
  SkeletonRows,
  StatCard,
  StatusText,
} from '../ui/Primitives';
import type { AcademicYear, Course, FeeStructure, Student, StudentFee } from '../../types/edumanage';

export function FeesModule() {
  const { user, settings, apiFetch } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.roleName === 'ADMIN';

  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');

  const [structModal, setStructModal] = useState(false);
  const [payModal, setPayModal] = useState<StudentFee | null>(null);

  const [structForm, setStructForm] = useState({
    title: '',
    amount: 2500,
    dueDate: new Date().toISOString().slice(0, 10),
    frequency: 'Semester',
    courseId: '',
    academicYearId: '',
    assignToEnrolled: true,
  });

  const [payForm, setPayForm] = useState({
    amount: 0,
    method: 'Bank Transfer' as 'Bank Transfer' | 'Campus Cash Desk' | 'Cheque / DD' | 'Institutional Portal Ledger',
    referenceNo: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        feeStructures: FeeStructure[];
        studentFees: StudentFee[];
        students: Student[];
        courses: Course[];
        academicYears: AcademicYear[];
      }>('/api/fees');
      setFeeStructures(res.feeStructures);
      setStudentFees(res.studentFees);
      setStudents(res.students);
      setCourses(res.courses);
      setAcademicYears(res.academicYears);
      if (res.courses[0] && !structForm.courseId) {
        setStructForm((f) => ({
          ...f,
          courseId: res.courses[0].id,
          academicYearId: res.academicYears[0]?.id || 'ay_2026',
        }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load fees', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalBilled = studentFees.reduce((s, f) => s + f.totalAmount, 0);
  const totalCollected = studentFees.reduce((s, f) => s + f.paidAmount, 0);
  const totalPending = Math.max(0, totalBilled - totalCollected);

  const filteredFees = studentFees.filter((f) => !filterStatus || f.status === filterStatus);

  const handleCreateStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/fees/structures', {
        method: 'POST',
        body: JSON.stringify(structForm),
      });
      showToast('Fee structure created and assigned.', 'success');
      setStructModal(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create fee structure', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    try {
      await apiFetch(`/api/fees/${payModal.id}/pay`, {
        method: 'POST',
        body: JSON.stringify(payForm),
      });
      showToast('Payment recorded and receipt generated.', 'success');
      setPayModal(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    }
  };

  const sendReminder = async (feeId: string) => {
    try {
      await apiFetch(`/api/fees/${feeId}/remind`, { method: 'POST' });
      showToast('Fee reminder notification dispatched to student.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reminder failed', 'error');
    }
  };

  if (loading) return <SkeletonRows count={5} />;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Billed" value={formatCurrency(totalBilled)} icon={<CreditCard className="w-4 h-4" />} />
        <StatCard label="Total Collected" value={formatCurrency(totalCollected)} icon={<CreditCard className="w-4 h-4" />} />
        <StatCard label="Pending Balance" value={formatCurrency(totalPending)} icon={<CreditCard className="w-4 h-4" />} />
      </div>

      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          {['', 'PAID', 'PARTIALLY_PAID', 'PENDING', 'OVERDUE'].map((st) => (
            <button
              key={st || 'ALL'}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                filterStatus === st
                  ? 'bg-indigo-500/25 border-indigo-400 text-white'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {st ? st.replace('_', ' ') : 'All Invoices'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">
            Institutional ledger mode (offline/bank transfer settlements)
          </span>
          {isAdmin && (
            <Button size="sm" onClick={() => setStructModal(true)}>
              <Plus className="w-4 h-4" /> Create Fee Structure
            </Button>
          )}
        </div>
      </GlassCard>

      {filteredFees.length === 0 ? (
        <EmptyState title="No Fee Records" description="No student fee invoices match the selected filter." />
      ) : (
        <GlassCard className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-white/[0.02] text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Fee Structure</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredFees.map((fee) => {
                  const stu = students.find((s) => s.id === fee.studentId);
                  const balance = Math.max(0, fee.totalAmount - fee.paidAmount);
                  const latestPayment = fee.payments[fee.payments.length - 1];
                  return (
                    <tr key={fee.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{stu?.fullName || fee.studentId}</div>
                        <div className="text-xs text-slate-400 font-mono">{stu?.studentCode}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">{fee.title}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{formatCurrency(fee.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-400">{formatCurrency(fee.paidAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-300">{formatCurrency(balance)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">{fee.dueDate}</td>
                      <td className="px-4 py-3"><StatusText status={fee.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {latestPayment && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                downloadFeeReceiptPdf(settings?.institutionName || 'EduManage', stu, fee, latestPayment)
                              }
                            >
                              <Download className="w-3.5 h-3.5" /> Receipt
                            </Button>
                          )}
                          {isAdmin && balance > 0 && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => {
                                  setPayForm({ amount: balance, method: 'Bank Transfer', referenceNo: '', notes: '' });
                                  setPayModal(fee);
                                }}
                              >
                                Record Payment
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => sendReminder(fee.id)}
                                title="Send Fee Reminder"
                              >
                                <Bell className="w-3.5 h-3.5 text-amber-300" />
                              </Button>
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
        </GlassCard>
      )}

      {isAdmin && feeStructures.length > 0 && (
        <GlassCard className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-white">Active Fee Structures</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {feeStructures.map((fs) => (
              <div key={fs.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-1">
                <div className="font-semibold text-white">{fs.title}</div>
                <div className="font-mono text-cyan-300 text-sm font-bold">{formatCurrency(fs.amount)}</div>
                <div className="text-slate-400">{fs.frequency} · Due {fs.dueDate}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <Modal open={structModal} onClose={() => setStructModal(false)} title="Create Fee Structure">
        <form onSubmit={handleCreateStructure} className="space-y-4">
          <Input label="Fee Title" required value={structForm.title} onChange={(e) => setStructForm((f) => ({ ...f, title: e.target.value }))} placeholder="Laboratory & Exam Fee 2026" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Amount (USD)" type="number" required value={structForm.amount} onChange={(e) => setStructForm((f) => ({ ...f, amount: Number(e.target.value) }))} />
            <Input label="Due Date" type="date" required value={structForm.dueDate} onChange={(e) => setStructForm((f) => ({ ...f, dueDate: e.target.value }))} />
            <Select label="Course Program" value={structForm.courseId} onChange={(e) => setStructForm((f) => ({ ...f, courseId: e.target.value }))}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select label="Frequency" value={structForm.frequency} onChange={(e) => setStructForm((f) => ({ ...f, frequency: e.target.value }))}>
              <option value="Semester">Semester</option>
              <option value="Annual">Annual</option>
              <option value="One-Time">One-Time</option>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={structForm.assignToEnrolled} onChange={(e) => setStructForm((f) => ({ ...f, assignToEnrolled: e.target.checked }))} />
            Automatically assign to all students enrolled in this course
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setStructModal(false)}>Cancel</Button>
            <Button type="submit">Create &amp; Assign</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title="Record Fee Payment">
        {payModal && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="text-xs text-slate-300">
              Recording settlement for <span className="text-white font-semibold">{payModal.title}</span>. Remaining balance:{' '}
              <span className="font-mono text-amber-300">{formatCurrency(Math.max(0, payModal.totalAmount - payModal.paidAmount))}</span>
            </div>
            <Input
              label="Payment Amount (Partial or Full)"
              type="number"
              step="0.01"
              max={Math.max(0, payModal.totalAmount - payModal.paidAmount)}
              required
              value={payForm.amount}
              onChange={(e) => setPayForm((f) => ({ ...f, amount: Number(e.target.value) }))}
            />
            <Select label="Payment Method" value={payForm.method} onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value as any }))}>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Campus Cash Desk">Campus Cash Desk</option>
              <option value="Cheque / DD">Cheque / DD</option>
              <option value="Institutional Portal Ledger">Institutional Portal Ledger</option>
            </Select>
            <Input label="Transaction Reference #" value={payForm.referenceNo} onChange={(e) => setPayForm((f) => ({ ...f, referenceNo: e.target.value }))} placeholder="NEFT / Receipt Ref" />
            <Input label="Notes" value={payForm.notes} onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Semester installment" />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>Cancel</Button>
              <Button type="submit">Confirm Payment</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
