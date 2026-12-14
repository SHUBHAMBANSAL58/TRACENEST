import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BellRing, CheckCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { EmptyCommandState, GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { fetchNotifications, markNotificationAsRead } from '../lib/dataService';

export function NotificationsPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationAsRead(user!, id, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
    },
  });

  const notifications = notificationsQuery.data || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visible = filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <AppShell
      title="Notification Centre"
      breadcrumb="TRACENEST / Notifications"
      unreadCount={unreadCount}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="inline-flex items-center gap-1 p-1 tn-panel-elevated rounded-lg">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === 'unread'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <Link to="/settings" className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline">
          Notification Preferences
        </Link>
      </div>

      {notificationsQuery.isLoading ? (
        <div className="tn-panel rounded-xl p-8">
          <GeometricLoader label="Loading alert feed..." />
        </div>
      ) : visible.length === 0 ? (
        <EmptyCommandState
          icon={<BellRing className="w-5 h-5" />}
          title={filter === 'unread' ? 'No unread notifications' : 'No safety alerts generated yet'}
          description="Alerts are created automatically when a verified, published notice matches one of your subscribed products."
        />
      ) : (
        <div className="space-y-4">
          {visible.map((notif) => (
            <article
              key={notif.id}
              className={`tn-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                notif.isRead ? '' : 'border-cyan-500/40'
              }`}
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <MatchStatusSignal status={notif.matchStatus} />
                  <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                    {notif.createdAt.slice(0, 10)} · {notif.deliveryChannel} · {notif.isRead ? 'Read' : 'Unread'}
                  </span>
                </div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  {notif.title}
                </h2>
                <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">{notif.message}</p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium">
                  <Link to={`/vault/${notif.productId}`} className="text-sky-600 dark:text-cyan-400 hover:underline">
                    Inspect Product Dossier
                  </Link>
                  {notif.matchStatus !== 'warranty_expiring' && !notif.noticeId.startsWith('warranty_') && (
                    <>
                      <Link to={`/radar/${notif.noticeId}`} className="text-sky-600 dark:text-cyan-400 hover:underline">
                        Open Official Notice
                      </Link>
                      <Link
                        to={`/chat?noticeId=${encodeURIComponent(notif.noticeId)}&productId=${encodeURIComponent(notif.productId)}`}
                        className="text-[var(--tn-text-secondary)] hover:text-sky-600 dark:hover:text-cyan-400 hover:underline"
                      >
                        Dispatch to Google Chat
                      </Link>
                    </>
                  )}
                </div>
              </div>

              {!notif.isRead && (
                <button
                  type="button"
                  disabled={markReadMutation.isPending}
                  onClick={() => markReadMutation.mutate(notif.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg whitespace-nowrap shrink-0"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  Mark as Read
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
