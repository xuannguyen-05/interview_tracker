import {
  Award,
  Bell,
  CalendarClock,
  Clock,
  XCircle,
} from "lucide-react";

export const NOTIFICATION_THEME = {
  FOLLOW_UP_7: {
    bar: "bg-amber-400",
    iconBg: "bg-amber-50 text-amber-500",
    Icon: Clock,
  },
  FOLLOW_UP_10: {
    bar: "bg-amber-500",
    iconBg: "bg-amber-50 text-amber-600",
    Icon: Bell,
  },
  INTERVIEW: {
    bar: "bg-blue-500",
    iconBg: "bg-blue-50 text-blue-600",
    Icon: CalendarClock,
  },
  OFFER: {
    bar: "bg-emerald-500",
    iconBg: "bg-emerald-50 text-emerald-600",
    Icon: Award,
  },
  REJECTED: {
    bar: "bg-rose-500",
    iconBg: "bg-rose-50 text-rose-500",
    Icon: XCircle,
  },
};

export const getNotificationCompany = (notification, t) =>
  notification?.application?.company_name || t("notifications.defaultCompany");

export const getNotificationTitle = (notification, t) =>
  t(`notifications.${notification?.type}.title`, {
    defaultValue: notification?.type || t("application.notifications.defaultTitle"),
  });

export const getNotificationMessage = (notification, t) =>
  t(`notifications.${notification?.type}.message`, {
    company: getNotificationCompany(notification, t),
    defaultValue: "",
  });
