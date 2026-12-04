import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Megaphone, Plus, Trash2 } from 'lucide-react';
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
import type { Announcement, ClassRoom, NotificationItem } from '../../types/edumanage';

export function AnnouncementsModule() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canPost = user?.roleName === 'ADMIN' || user?.roleName === 'TEACHER';

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    content: '',
    targetRole: 'ALL' as 'ALL' | 'TEACHER' | 'STUDENT' | 'CLASS',
    targetClassId: '',
    priority: 'NORMAL' as 'NORMAL' | 'IMPORTANT' | 'URGENT',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ announcements: Announcement[]; classes: ClassRoom[] }>('/api/announcements');
      setAnnouncements(res.announcements);
      setClasses(res.classes);
      if (res.classes[0]) setForm((f) => ({ ...f, targetClassId: f.targetClassId || res.classes[0].id }));
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/announcements', { method: 'POST', body: JSON.stringify(form) });
      showToast('Announcement published and notifications dispatched.', 'success');
      setModalOpen(false);
      setForm((f) => ({ ...f, title: '', content: '' }));
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/announcements/${id}`, { method: 'DELETE' });
      showToast('Announcement removed.', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <GlassCard className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
          <Megaphone className="w-4 h-4 text-cyan-300" />
          <span>Institutional Notices &amp; Announcements</span>
        </div>
        {canPost && (
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Publish Notice
          </Button>
        )}
      </GlassCard>

      {announcements.length === 0 ? (
        <EmptyState title="No Announcements" description="No notices have been published yet." />
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => (
            <GlassCard key={a.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="font-mono text-cyan-300">Target: {a.targetRole}</span>
                  <span aria-hidden="true">·</span>
                  <span>By {a.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{new Date(a.publishedAt).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusText status={a.priority} />
                  {user?.roleName === 'ADMIN' && (
                    <button onClick={() => handleDelete(a.id)} className="text-slate-500 hover:text-rose-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <h3 className="font-display text-lg font-semibold text-white">{a.title}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{a.content}</p>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Publish Announcement">
        <form onSubmit={handlePublish} className="space-y-4">
          <Input label="Title" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Audience" value={form.targetRole} onChange={(e) => setForm((f) => ({ ...f, targetRole: e.target.value as any }))}>
              <option value="ALL">All Campus Users</option>
              <option value="STUDENT">Students Only</option>
              <option value="TEACHER">Teachers Only</option>
              <option value="CLASS">Specific Class</option>
            </Select>
            <Select label="Priority" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as any }))}>
              <option value="NORMAL">Normal</option>
              <option value="IMPORTANT">Important</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>
          {form.targetRole === 'CLASS' && (
            <Select label="Target Class" value={form.targetClassId} onChange={(e) => setForm((f) => ({ ...f, targetClassId: e.target.value }))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}
            </Select>
          )}
          <Textarea label="Message Content" rows={4} required value={form.content} onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Publish Notice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function NotificationsModule() {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
  };

  const markAll = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    showToast('All notifications marked as read.', 'success');
  };

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <GlassCard className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Bell className="w-4 h-4 text-cyan-300" />
          <span>Notification Inbox ({items.filter((i) => !i.isRead).length} unread)</span>
        </div>
        <Button size="sm" variant="secondary" onClick={markAll}>
          <CheckCheck className="w-4 h-4" /> Mark All Read
        </Button>
      </GlassCard>

      {items.length === 0 ? (
        <EmptyState title="Inbox Empty" description="You have no notifications right now." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <GlassCard key={n.id} className={`flex items-start justify-between gap-4 ${n.isRead ? 'opacity-65' : ''}`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{n.title}</span>
                  <span className="text-[11px] font-mono text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-xs text-slate-300">{n.message}</p>
              </div>
              {!n.isRead && (
                <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                  Mark Read
                </Button>
              )}
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
