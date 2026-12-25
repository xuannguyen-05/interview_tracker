import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, CheckCheck, X } from "lucide-react";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/services/notificationService";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { socket } from "@/socket/socket";
import {
  NOTIFICATION_THEME,
  getNotificationMessage,
  getNotificationTitle,
} from "./notificationUtils";

export default function NotificationPanel({ onClose, onUnreadChange }) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getNotifications()
      .then((res) => {
        if (cancelled) return;
        const data = res.data || [];
        setNotifications(data);
        onUnreadChange?.(data.filter((n) => !n.is_read).length);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setError(getErrorMessage(err, t("application.loadError")));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [onUnreadChange, t]);

  useEffect(() => {
    const handleRealtimeNotification = (newNotification) => {
      setNotifications((prev) => {
        const exists = prev.some(
          (item) => item.notification_id === newNotification?.notification_id
        );
        if (exists) return prev;
        return [newNotification, ...prev];
      });
    };

    socket.on("notification:new", handleRealtimeNotification);
    return () => {
      socket.off("notification:new", handleRealtimeNotification);
    };
  }, []);

  async function handleNotificationClick(notification) {
    if (!notification.is_read) {
      try {
        await markNotificationRead(notification.notification_id);
        setNotifications((prev) => {
          const updated = prev.map((n) =>
            n.notification_id === notification.notification_id
              ? { ...n, is_read: true }
              : n
          );
          onUnreadChange?.(updated.filter((n) => !n.is_read).length);
          return updated;
        });
      } catch (err) {
        console.error(err);
      }
    }

    if (notification.application_id) {
      onClose();
      navigate(`/application?highlight=${notification.application_id}`);
    }
  }

  async function handleMarkAllAsRead() {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => {
        const updated = prev.map((n) => ({ ...n, is_read: true }));
        onUnreadChange?.(0);
        return updated;
      });
    } catch (err) {
      console.error(err);
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const locale = i18n.language?.startsWith("vi") ? "vi-VN" : "en-US";

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="fixed right-4 top-[74px] z-50 flex max-h-[420px] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/10 sm:right-6">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {t("application.notifications.title")}
            </h3>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-600">
                {unreadCount}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 transition hover:bg-blue-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{t("application.notifications.markAllAsRead")}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400">
              {t("application.notifications.loading")}
            </div>
          ) : error ? (
            <div className="px-4 py-10 text-center text-xs text-rose-600">
              {error}
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <div className="mb-2.5 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400">
                <Bell className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-slate-400">
                {t("application.notifications.empty")}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {notifications.map((notification) => {
                const theme =
                  NOTIFICATION_THEME[notification.type] ||
                  NOTIFICATION_THEME.FOLLOW_UP_7;
                const Icon = theme.Icon;
                const title = getNotificationTitle(notification, t);
                const message = getNotificationMessage(notification, t);
                const company = notification?.application?.company_name;
                const position = notification?.application?.position;

                return (
                  <div
                    key={notification.notification_id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`relative flex cursor-pointer items-start gap-3 overflow-hidden rounded-xl p-3 transition ${
                      !notification.is_read
                        ? "bg-blue-50/50 hover:bg-blue-50/80"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`absolute bottom-2 left-0 top-2 w-1 rounded-r-full ${theme.bar}`}
                    />
                    <div
                      className={`ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${theme.iconBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {title}
                        </p>
                        {!notification.is_read ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                        ) : null}
                      </div>

                      {company ? (
                        <p className="mt-0.5 truncate text-xs font-semibold text-slate-700">
                          {company}
                          {position ? ` · ${position}` : ""}
                        </p>
                      ) : null}

                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        {message}
                      </p>

                      <p className="mt-1 text-[10px] text-slate-400">
                        {new Date(notification.created_at).toLocaleString(locale, {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
