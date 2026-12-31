import { NavLink, useNavigate } from "react-router-dom";
import {
  Briefcase,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LogOut,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { useAuthStore } from "@/stores/useAuthStore";
import { toastService } from "@/services/toastService";
import { socket } from "@/socket/socket";
import http from "@/services/http";

export default function Sidebar({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === "ADMIN";
  const { t } = useTranslation();

  function openQuickAdd() {
    onCloseMobile?.();
    if (window.location.pathname !== "/application") {
      navigate("/application");
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("quickAdd"));
      }, 80);
      return;
    }
    window.dispatchEvent(new CustomEvent("quickAdd"));
  }

  async function handleSignOut() {
    try {
      socket.disconnect();
      await http.post("/auth/logout");
      toastService.showByModule("auth", "logout", "success");
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  const fullName = user?.full_name?.trim() || (isAdmin ? "Admin" : "User");
  const email = user?.email?.trim() || "No email";
  const avatarInitial = fullName[0]?.toUpperCase() || (isAdmin ? "A" : "U");

  const navClassName = ({ isActive }) =>
    `group flex items-center rounded-2xl text-sm font-semibold transition-all ${
      collapsed ? "justify-center px-0 py-3" : "gap-3.5 px-4 py-3"
    } ${
      isActive
        ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200/80"
        : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-950"
    }`;

  const scrollToSection = (id) => {
    onCloseMobile?.();
    if (window.location.pathname !== "/admin") {
      navigate("/admin");
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } else {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const sidebarBody = (isMobileDrawer = false) => {
    const isMini = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col">
        {isMobileDrawer ? (
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 lg:hidden">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Menu
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="grid h-8 w-8 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {isAdmin ? (
          <nav className="flex flex-1 flex-col gap-1.5 px-3.5 pt-4">
            {!isMini ? (
              <p className="mb-1 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t("admin.systemAdmin")}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => scrollToSection("overview")}
              title={t("admin.overview")}
              className={`flex w-full items-center rounded-2xl bg-blue-50 text-left text-sm font-semibold text-blue-700 transition hover:bg-blue-100/70 ${
                isMini ? "justify-center py-3" : "gap-3.5 px-4 py-3"
              }`}
            >
              <LayoutGrid className="h-5 w-5 shrink-0 text-blue-600" />
              {!isMini ? <span>{t("admin.overview")}</span> : null}
            </button>

            <button
              type="button"
              onClick={() => scrollToSection("job-stats")}
              title={t("admin.jobStats")}
              className={`flex w-full items-center rounded-2xl text-left text-sm font-semibold text-slate-600 transition hover:bg-slate-100/70 hover:text-slate-950 ${
                isMini ? "justify-center py-3" : "gap-3.5 px-4 py-3"
              }`}
            >
              <Briefcase className="h-5 w-5 shrink-0 text-slate-500" />
              {!isMini ? <span>{t("admin.jobStats")}</span> : null}
            </button>

            <button
              type="button"
              onClick={() => scrollToSection("users-section")}
              title={t("admin.userManagement")}
              className={`flex w-full items-center rounded-2xl text-left text-sm font-semibold text-slate-600 transition hover:bg-slate-100/70 hover:text-slate-950 ${
                isMini ? "justify-center py-3" : "gap-3.5 px-4 py-3"
              }`}
            >
              <Users className="h-5 w-5 shrink-0 text-slate-500" />
              {!isMini ? <span>{t("admin.userManagement")}</span> : null}
            </button>
          </nav>
        ) : (
          <nav className="flex flex-1 flex-col gap-1.5 px-3.5 pt-4">
            <NavLink
              to="/dashboard"
              className={navClassName}
              title={isMini ? t("sidebar.dashboard") : undefined}
              onClick={() => onCloseMobile?.()}
            >
              {({ isActive }) => (
                <>
                  <LayoutGrid
                    className={`h-5 w-5 shrink-0 transition ${
                      isActive
                        ? "text-blue-600"
                        : "text-slate-400 group-hover:text-slate-700"
                    }`}
                  />
                  {!isMini ? (
                    <span className="truncate">{t("sidebar.dashboard")}</span>
                  ) : null}
                </>
              )}
            </NavLink>

            <NavLink
              to="/application"
              className={navClassName}
              title={isMini ? t("sidebar.myApplications") : undefined}
              onClick={() => onCloseMobile?.()}
            >
              {({ isActive }) => (
                <>
                  <BriefcaseBusiness
                    className={`h-5 w-5 shrink-0 transition ${
                      isActive
                        ? "text-blue-600"
                        : "text-slate-400 group-hover:text-slate-700"
                    }`}
                  />
                  {!isMini ? (
                    <span className="truncate">{t("sidebar.myApplications")}</span>
                  ) : null}
                </>
              )}
            </NavLink>

            <NavLink
              to="/assistant"
              className={navClassName}
              title={isMini ? t("sidebar.assistant") : undefined}
              onClick={() => onCloseMobile?.()}
            >
              {({ isActive }) => (
                <>
                  <Sparkles
                    className={`h-5 w-5 shrink-0 transition ${
                      isActive
                        ? "text-blue-600"
                        : "text-blue-500 group-hover:text-blue-600"
                    }`}
                  />
                  {!isMini ? (
                    <span className="truncate">{t("sidebar.assistant")}</span>
                  ) : null}
                </>
              )}
            </NavLink>

            <button
              type="button"
              onClick={openQuickAdd}
              title={isMini ? t("sidebar.quickAddJob") : undefined}
              className={`mt-3 inline-flex items-center justify-center whitespace-nowrap rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-700 hover:to-sky-600 ${
                isMini ? "h-11 w-11 self-center p-0" : "gap-2 px-4 py-3"
              }`}
            >
              <Plus className="h-5 w-5 shrink-0" />
              {!isMini ? <span>{t("sidebar.quickAddJob")}</span> : null}
            </button>
          </nav>
        )}

        {/* Bottom User Area */}
        <div className="mt-auto shrink-0 border-t border-slate-100 p-3.5">
          <button
            type="button"
            onClick={handleSignOut}
            title={isMini ? t("sidebar.signOut") : undefined}
            className={`flex w-full items-center rounded-xl py-2.5 text-sm font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 ${
              isMini ? "justify-center px-0" : "gap-3 px-3"
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isMini ? <span>{t("sidebar.signOut")}</span> : null}
          </button>

          <div
            className={`mt-2 flex items-center rounded-2xl bg-slate-50/90 p-2 ${
              isMini ? "justify-center" : "gap-3"
            }`}
            title={isMini ? `${fullName} (${email})` : undefined}
          >
            <div
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${
                isAdmin
                  ? "bg-blue-600 text-white"
                  : "bg-blue-100 text-blue-700"
              }`}
            >
              {avatarInitial}
            </div>
            {!isMini ? (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {fullName}
                  </p>
                  {isAdmin ? (
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold text-blue-700">
                      ADMIN
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-[11px] text-slate-400">{email}</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Rail with centered border-edge toggle */}
      <aside
        className={`relative hidden h-full shrink-0 border-r border-slate-200/80 bg-white transition-all duration-200 lg:block ${
          collapsed ? "w-[76px]" : "w-[260px]"
        }`}
      >
        {sidebarBody(false)}

        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
            aria-label={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
            className="absolute -right-3.5 top-1/2 z-20 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition-all hover:scale-110 hover:border-blue-300 hover:text-blue-600"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-[264px] bg-white shadow-2xl">
            {sidebarBody(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
