import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu } from "lucide-react";

import Sidebar from "./Sidebar";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import Brand from "@/components/common/Brand";
import NotificationBell from "@/components/notification/NotificationBell";
import { useAuthStore } from "@/stores/useAuthStore";
import { socket } from "@/socket/socket";

const SIDEBAR_STORAGE_KEY = "intertrack-sidebar-collapsed";

function TypingTitle({ text }) {
  const [visibleLength, setVisibleLength] = useState(0);

  useEffect(() => {
    if (!text) return;

    const interval = setInterval(() => {
      setVisibleLength((prev) => {
        const next = prev + 1;
        if (next >= text.length) {
          clearInterval(interval);
        }
        return next;
      });
    }, 35);

    return () => clearInterval(interval);
  }, [text]);

  return (
    <span className="inline-flex items-center truncate text-lg font-bold text-slate-800 md:text-xl">
      {text.slice(0, visibleLength)}
      <span className="ml-1 inline-block h-6 w-[2px] animate-pulse bg-blue-600" />
    </span>
  );
}

export default function MainLayout({ children }) {
  const location = useLocation();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);

  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  // Maintain Socket.IO connection & registration for authenticated users
  useEffect(() => {
    if (!user?.user_id) return;

    const handleConnect = () => {
      socket.emit("register", user.user_id);
    };

    socket.on("connect", handleConnect);
    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    return () => {
      socket.off("connect", handleConnect);
    };
  }, [user?.user_id]);

  function toggleSidebar() {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }

  const pageTitle =
    location.pathname.startsWith("/application")
      ? t("application.title")
      : location.pathname.startsWith("/dashboard")
        ? t("dashboard.title")
        : location.pathname.startsWith("/assistant")
          ? t("ai.pageTitle")
          : location.pathname.startsWith("/admin")
            ? "Admin Portal"
            : "";

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900">
      <div className="relative flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div className="flex h-[68px] items-center justify-between gap-4 px-5 lg:px-0">
            <div className="flex min-w-0 items-center">
              {/* Mobile menu toggle */}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="mr-3 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-50 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div
                className={`flex items-center transition-all duration-200 lg:h-[68px] lg:border-r lg:border-slate-200/80 ${
                  isCollapsed
                    ? "lg:w-[76px] lg:justify-center lg:px-0"
                    : "lg:w-[260px] lg:px-5"
                }`}
              >
                <Brand to="/application" compact={isCollapsed} />
              </div>

              {pageTitle ? (
                <div className="hidden min-w-0 truncate pl-5 sm:block">
                  <TypingTitle key={pageTitle} text={pageTitle} />
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2.5 lg:pr-6">
              <NotificationBell />
              <LanguageSwitcher />
            </div>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <div className="fixed bottom-0 left-0 top-[68px] z-30 h-[calc(100vh-68px)]">
            <Sidebar
              collapsed={isCollapsed}
              onToggleCollapse={toggleSidebar}
              mobileOpen={mobileOpen}
              onCloseMobile={() => setMobileOpen(false)}
            />
          </div>

          <div
            className={`ml-0 min-w-0 flex-1 overflow-y-auto transition-all duration-200 ${
              isCollapsed ? "lg:ml-[76px]" : "lg:ml-[260px]"
            }`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
