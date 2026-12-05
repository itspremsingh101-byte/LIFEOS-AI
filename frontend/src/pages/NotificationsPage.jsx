import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, ShieldAlert, Check, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Button, Badge, Skeleton, EmptyState } from '../components/ui/Primitives.jsx';

export default function NotificationsPage() {
  const { addToast, notifyBrowser } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [browserPerm, setBrowserPerm] = useState(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const loadAll = async () => {
    try {
      const [nRes, aRes] = await Promise.all([api.get('/notifications'), api.get('/approvals')]);
      setNotifications(nRes.data.data.notifications || []);
      setApprovals(aRes.data.data.approvals || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      addToast('All notifications marked read.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const resolveApproval = async (id, decision) => {
    try {
      await api.post(`/approvals/${id}/${decision}`);
      addToast(
        decision === 'approve' ? 'Action approved and executed.' : 'Action rejected safely.',
        decision === 'approve' ? 'success' : 'info'
      );
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      notifyBrowser('LIFEOS AI', 'Browser reminders and alerts are now enabled.');
      addToast('Browser notifications enabled.', 'success');
    }
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bell className="h-6 w-6 text-violet-400" /> Notifications &amp; Approvals
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review proactive alerts, daily reminders, weekly reports, and human-in-the-loop approvals.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {browserPerm === 'default' && (
            <Button variant="secondary" size="sm" onClick={requestBrowserPermission}>
              Enable Browser Alerts
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </Button>
        </div>
      </div>

      {/* Human Approval Queue */}
      {pendingApprovals.length > 0 && (
        <Card className="p-5 border-amber-500/40 bg-amber-950/15 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
            <ShieldAlert className="h-4 w-4" />
            <span>Pending Human Approvals ({pendingApprovals.length})</span>
          </div>
          <div className="space-y-2.5">
            {pendingApprovals.map((app) => (
              <div
                key={app._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-[#070b15] p-4"
              >
                <div className="space-y-1">
                  <Badge tone="amber">{app.action}</Badge>
                  <p className="text-sm text-white">{app.description}</p>
                  <p className="text-xs text-slate-400">
                    Expires: {new Date(app.expiresAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" variant="danger" onClick={() => resolveApproval(app._id, 'reject')}>
                    <X className="h-3.5 w-3.5" /> Reject
                  </Button>
                  <Button size="sm" onClick={() => resolveApproval(app._id, 'approve')}>
                    <Check className="h-3.5 w-3.5" /> Approve
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Notifications Feed */}
      {loading ? (
        <Skeleton className="h-64" />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You are all caught up"
          description="Daily plans, task reminders, adaptation alerts, and weekly reports will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card
              key={n._id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                !n.read ? 'border-violet-500/40' : 'opacity-80'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge tone={!n.read ? 'violet' : 'slate'}>{n.type}</Badge>
                  <span className="text-sm font-semibold text-white">{n.title}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{n.message}</p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              {!n.read && (
                <Button size="sm" variant="ghost" onClick={() => markRead(n._id)}>
                  Mark Read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
