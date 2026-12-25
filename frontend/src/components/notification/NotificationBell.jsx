import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, X } from "lucide-react";
import toast from "react-hot-toast";

import { useAuthStore } from "@/stores/useAuthStore";
import { getUnreadCount } from "@/services/notificationService";
import { socket } from "@/socket/socket";
import NotificationPanel from "./NotificationPanel";
import {
  NOTIFICATION_THEME,
  getNotificationMessage,
  getNotificationTitle,
} from "./notificationUtils";

export default function NotificationBell() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === "ADMIN";

  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!user?.user_id || isAdmin) return;

    async function loadUnreadCount() {
      try {
        const res = await getUnreadCount();
        setUnreadCount(res.data?.count || 0);
      } catch (err) {
        console.error(err);
      }
    }

    loadUnreadCount();
  }, [user?.user_id, isAdmin]);

  useEffect(() => {
    if (!user?.user_id || isAdmin) return;

    const handleRealtimeNotification = (notification) => {
      setUnreadCount((prev) => prev + 1);

      const theme =
        NOTIFICATION_THEME[notification?.type] || NOTIFICATION_THEME.FOLLOW_UP_7;
      const Icon = theme.Icon;
      const title = getNotificationTitle(notification, t);
      const message = getNotificationMessage(notification, t);
      const company = notification?.application?.company_name;
      const position = notification?.application?.position;

      toast.custom(
        (toastInstance) => (
          <div
            onClick={() => {
              toast.dismiss(toastInstance.id);
              if (notification?.application_id) {
                navigate(`/application?highlight=${notification.application_id}`);
              }
            }}
            className={`relative flex w-[360px] max-w-[calc(100vw-2rem)] cursor-pointer items-start gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xl shadow-slate-900/10 transition-all ${
              toastInstance.visible
                ? "translate-y-0 opacity-100"
                : "-translate-y-2 opacity-0"
            }`}
          >
            {/* Colored left accent bar */}
            <span
              className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.bar}`}
            />

            <div
              className={`ml-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${theme.iconBg}`}
            >
              <Icon className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900">{title}</p>
              {company ? (
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-700">
                  {company}
                  {position ? ` · ${position}` : ""}
                </p>
              ) : null}
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                {message}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toast.dismiss(toastInstance.id);
              }}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
        { duration: 5500, position: "top-right" }
      );
    };

    socket.on("notification:new", handleRealtimeNotification);
    return () => {
      socket.off("notification:new", handleRealtimeNotification);
    };
  }, [user?.user_id, isAdmin, navigate, t]);

  if (isAdmin) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative grid h-9 w-9 place-items-center rounded-xl border transition ${
          isOpen
            ? "border-blue-200 bg-blue-50 text-blue-600"
            : "border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        }`}
        aria-label={t("sidebar.notifications")}
        title={t("sidebar.notifications")}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <NotificationPanel
          onClose={() => setIsOpen(false)}
          onUnreadChange={setUnreadCount}
        />
      ) : null}
    </div>
  );
}
