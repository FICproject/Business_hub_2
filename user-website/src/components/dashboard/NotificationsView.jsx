import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Bell, CheckCircle2, RefreshCw } from 'lucide-react';
import { notificationsApi } from '../../services/api';
import { setNotifications } from '../../store';

export const NotificationsView = () => {
  const dispatch = useDispatch();
  const { notifications, unreadCount } = useSelector((state) => state.notifications);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [loading, setLoading] = useState(false);

  const loadNotifications = async () => {
    try {
      setLoading(true);
      const res = await notificationsApi.getMyNotifications();
      dispatch(
        setNotifications({
          notifications: res.data?.data || [],
          unreadCount: res.data?.unreadCount || 0,
        })
      );
    } catch (err) {
      console.log('Notifications load error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markAsRead(id);
      await loadNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllAsRead();
      await loadNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const filtered =
    filter === 'unread'
      ? notifications.filter((n) => !n.isRead && !n.read)
      : notifications;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-extrabold text-navy-950 flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-500" />
            Notifications &amp; Alerts
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Stay updated on course enrollments, live classes, job applications, and platform alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === 'all' ? 'bg-navy-950 text-white shadow-xs' : 'text-slate-600 hover:text-navy-950'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === 'unread' ? 'bg-navy-950 text-white shadow-xs' : 'text-slate-600 hover:text-navy-950'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}

          <button
            type="button"
            onClick={loadNotifications}
            className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600"
            title="Refresh notifications"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-600">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </p>
            <p className="text-xs text-slate-400">
              New alerts and platform updates will appear here.
            </p>
          </div>
        ) : (
          filtered.map((n) => {
            const isRead = Boolean(n.isRead || n.read);
            return (
              <div
                key={n._id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isRead ? 'bg-white' : 'bg-amber-50/40'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!isRead && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />}
                    <h4 className="text-sm font-extrabold text-navy-950">{n.title}</h4>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : 'Recent'}
                  </p>
                </div>

                {!isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n._id)}
                    className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
