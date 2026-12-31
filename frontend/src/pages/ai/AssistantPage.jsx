import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowUp,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  MessageSquarePlus,
  MessageSquareQuote,
  Pencil,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";

import KnowledgeDrawerModal from "@/components/ai/KnowledgeDrawerModal";
import MarkdownMessage from "@/components/ai/MarkdownMessage";
import MessageCitations from "@/components/ai/MessageCitations";
import {
  createConversationApi,
  deleteConversationApi,
  getConversationByIdApi,
  getConversationsApi,
  sendMessageApi,
  updateConversationTitleApi,
} from "@/services/aiService";
import { getApplications } from "@/services/applicationService";
import { getDocumentsApi } from "@/services/knowledgeService";
import { useAuthStore } from "@/stores/useAuthStore";
import { getErrorMessage } from "@/utils/getErrorMessage";

function formatShortDate(dateValue) {
  if (!dateValue) return "";
  return new Date(dateValue).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function CopyButton({ text, copyLabel, copiedLabel }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
      title={copyLabel}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-500" />
          <span className="text-emerald-600">{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          <span>{copyLabel}</span>
        </>
      )}
    </button>
  );
}

function ApplicationContextPicker({
  applications,
  value,
  onChange,
  generalLabel,
  contextLabel,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedApp = applications.find(
    (app) => String(app.application_id) === String(value || "")
  );
  const triggerText = selectedApp
    ? `${selectedApp.company_name} — ${selectedApp.position}`
    : generalLabel;

  function choose(nextValue) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative inline-flex max-w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={contextLabel}
        className={`inline-flex h-8 max-w-[260px] sm:max-w-[340px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
          selectedApp
            ? "border-blue-200/90 bg-blue-50/80 text-blue-700 hover:border-blue-300 hover:bg-blue-50"
            : "border-slate-200/90 bg-slate-50/90 text-slate-600 hover:border-slate-300 hover:bg-slate-100/80"
        }`}
      >
        <BriefcaseBusiness
          className={`h-3.5 w-3.5 shrink-0 ${
            selectedApp ? "text-blue-600" : "text-slate-400"
          }`}
        />
        <span className="truncate">{triggerText}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            selectedApp ? "text-blue-500" : "text-slate-400"
          } ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={contextLabel}
          className="absolute bottom-full left-0 z-30 mb-2 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5"
        >
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {contextLabel}
          </div>

          <button
            type="button"
            role="option"
            aria-selected={!selectedApp}
            onClick={() => choose("")}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
              !selectedApp
                ? "bg-blue-50 font-semibold text-blue-700"
                : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span className="truncate">{generalLabel}</span>
            {!selectedApp ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            ) : null}
          </button>

          {applications.length > 0 ? (
            <div className="mt-1 max-h-52 space-y-0.5 overflow-y-auto border-t border-slate-100 pt-1">
              {applications.map((app) => {
                const appIdStr = String(app.application_id);
                const isSelected = String(value || "") === appIdStr;

                return (
                  <button
                    key={app.application_id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => choose(appIdStr)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                      isSelected
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold leading-tight">
                        {app.company_name}
                      </p>
                      <p
                        className={`truncate text-[11px] leading-tight ${
                          isSelected ? "text-blue-600/80" : "text-slate-400"
                        }`}
                      >
                        {app.position}
                      </p>
                    </div>
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function AssistantPage() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAppId = searchParams.get("applicationId");

  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [conversations, setConversations] = useState([]);
  const [applications, setApplications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [isKnowledgeOpen, setIsKnowledgeOpen] = useState(false);
  const [ragEnabled, setRagEnabled] = useState(true);
  const [selectedApplicationId, setSelectedApplicationId] = useState(requestedAppId || "");

  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [creatingChat, setCreatingChat] = useState(false);
  const [sending, setSending] = useState(false);

  const [inputText, setInputText] = useState("");
  const [error, setError] = useState("");

  const [editingConvId, setEditingConvId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const handledQueryAppRef = useRef(false);
  const tempIdCounterRef = useRef(0);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending, scrollToBottom]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputText]);

  const loadConversationDetail = useCallback(
    async (conversationId) => {
      if (!conversationId) {
        setActiveConversation(null);
        setMessages([]);
        return;
      }

      try {
        setLoadingDetail(true);
        setError("");
        const res = await getConversationByIdApi(conversationId);
        setActiveConversation(res.data);
        setMessages(res.data?.messages || []);
      } catch (err) {
        setError(getErrorMessage(err, t("ai.errors.loadConversation")));
      } finally {
        setLoadingDetail(false);
      }
    },
    [t]
  );

  const handleCreateConversation = useCallback(
    async (explicitAppId) => {
      const appIdToUse =
        explicitAppId !== undefined ? explicitAppId : selectedApplicationId;
      try {
        setCreatingChat(true);
        setError("");
        const payload = appIdToUse ? { application_id: Number(appIdToUse) } : {};
        const res = await createConversationApi(payload);
        const created = res.data;

        setConversations((prev) => [
          { ...created, _count: { messages: 0 } },
          ...prev,
        ]);
        setActiveConversation(created);
        setMessages([]);
      } catch (err) {
        setError(getErrorMessage(err, t("ai.errors.createConversation")));
      } finally {
        setCreatingChat(false);
      }
    },
    [selectedApplicationId, t]
  );

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        setLoadingList(true);
        const [convRes, appRes, docRes] = await Promise.all([
          getConversationsApi(),
          getApplications(),
          getDocumentsApi().catch(() => ({ data: [] })),
        ]);

        if (cancelled) return;

        const convList = convRes.data || [];
        const appList = appRes.data || [];
        const docList = docRes.data || [];

        setConversations(convList);
        setApplications(appList);
        setDocuments(docList);

        if (requestedAppId && !handledQueryAppRef.current) {
          handledQueryAppRef.current = true;
          const numericAppId = Number(requestedAppId);
          setSelectedApplicationId(String(numericAppId));

          const existingForApp = convList.find(
            (c) => c.application_id === numericAppId
          );

          if (existingForApp) {
            await loadConversationDetail(existingForApp.conversation_id);
          } else {
            const createdRes = await createConversationApi({
              application_id: numericAppId,
            });
            if (cancelled) return;
            const created = createdRes.data;
            setConversations((prev) => [
              { ...created, _count: { messages: 0 } },
              ...prev,
            ]);
            setActiveConversation(created);
            setMessages([]);
          }

          setSearchParams({}, { replace: true });
        } else if (convList.length > 0) {
          await loadConversationDetail(convList[0].conversation_id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, t("ai.errors.loadList")));
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    }

    init();

    return () => {
      cancelled = true;
    };
  }, [requestedAppId, loadConversationDetail, setSearchParams, t]);

  async function handleDeleteConversation(e, conversationId) {
    e.stopPropagation();
    if (!window.confirm(t("ai.deleteConfirm"))) return;

    try {
      await deleteConversationApi(conversationId);
      const remaining = conversations.filter(
        (c) => c.conversation_id !== conversationId
      );
      setConversations(remaining);

      if (activeConversation?.conversation_id === conversationId) {
        if (remaining.length > 0) {
          await loadConversationDetail(remaining[0].conversation_id);
        } else {
          setActiveConversation(null);
          setMessages([]);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, t("ai.errors.deleteConversation")));
    }
  }

  function startRenameConversation(e, conv) {
    e?.stopPropagation();
    setIsHistoryOpen(true);
    setEditingConvId(conv.conversation_id);
    setEditingTitle(conv.title || "");
  }

  function cancelRenameConversation(e) {
    e?.stopPropagation();
    setEditingConvId(null);
    setEditingTitle("");
  }

  async function saveRenameConversation(e, conversationId) {
    e?.stopPropagation();
    const trimmed = editingTitle.trim();
    if (!trimmed || savingRename) return;

    try {
      setSavingRename(true);
      setError("");
      const res = await updateConversationTitleApi(conversationId, trimmed);
      const updated = res.data;

      setConversations((prev) =>
        prev.map((c) =>
          c.conversation_id === conversationId
            ? { ...c, title: updated.title }
            : c
        )
      );

      if (activeConversation?.conversation_id === conversationId) {
        setActiveConversation((prev) =>
          prev ? { ...prev, title: updated.title } : prev
        );
      }

      setEditingConvId(null);
      setEditingTitle("");
    } catch (err) {
      setError(getErrorMessage(err, t("ai.errors.renameConversation")));
    } finally {
      setSavingRename(false);
    }
  }

  async function handleSendMessage(customPrompt) {
    const content = (customPrompt ?? inputText).trim();
    if (!content || sending) return;

    setError("");
    if (customPrompt === undefined) {
      setInputText("");
    }

    try {
      setSending(true);

      let targetConversation = activeConversation;

      if (!targetConversation) {
        const payload = selectedApplicationId
          ? { application_id: Number(selectedApplicationId) }
          : {};
        const createdRes = await createConversationApi(payload);
        targetConversation = createdRes.data;
        setActiveConversation(targetConversation);
        setConversations((prev) => [
          { ...targetConversation, _count: { messages: 0 } },
          ...prev,
        ]);
      }

      tempIdCounterRef.current += 1;
      const tempId = `temp-${tempIdCounterRef.current}`;
      setMessages((prev) => [
        ...prev,
        {
          message_id: tempId,
          role: "USER",
          content,
        },
      ]);

      const res = await sendMessageApi(
        targetConversation.conversation_id,
        content,
        { use_rag: ragEnabled }
      );
      const { conversation: updatedConv, userMessage, assistantMessage } =
        res.data;

      const citedDocIds = assistantMessage?.metadata?.citations?.map(
        (c) => c.document_id
      );
      if (
        Array.isArray(citedDocIds) &&
        citedDocIds.some(
          (docId) => !documents.some((doc) => doc.document_id === docId)
        )
      ) {
        getDocumentsApi()
          .then((docRes) => setDocuments(docRes.data || []))
          .catch(() => {});
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.message_id !== tempId),
        userMessage,
        assistantMessage,
      ]);

      setActiveConversation((prev) =>
        prev ? { ...prev, ...updatedConv } : updatedConv
      );

      setConversations((prev) => {
        const others = prev.filter(
          (c) => c.conversation_id !== updatedConv.conversation_id
        );
        const current = prev.find(
          (c) => c.conversation_id === updatedConv.conversation_id
        );
        const nextCount = (current?._count?.messages ?? 0) + 2;
        return [
          {
            ...current,
            ...updatedConv,
            _count: { messages: nextCount },
          },
          ...others,
        ];
      });
    } catch (err) {
      setMessages((prev) =>
        prev.filter((m) => !String(m.message_id).startsWith("temp-"))
      );
      if (customPrompt === undefined) {
        setInputText(content);
      }
      setError(getErrorMessage(err, t("ai.errors.sendMessage")));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  }

  const isVi = i18n.language?.startsWith("vi");
  const contextApplication =
    activeConversation?.application ||
    applications.find((a) => String(a.application_id) === String(selectedApplicationId)) ||
    null;

  const starterCards = contextApplication
    ? [
        {
          icon: Target,
          title: isVi ? "Trọng tâm phỏng vấn" : "Interview Prep",
          prompt: t("ai.starters.jobPrep", {
            position: contextApplication.position,
            company: contextApplication.company_name,
          }),
        },
        {
          icon: MessageSquareQuote,
          title: isVi ? "Bộ câu hỏi sát JD" : "Role Questions",
          prompt: t("ai.starters.jobQuestions"),
        },
        {
          icon: Mail,
          title: isVi ? "Viết Email Follow-up" : "Follow-up Email",
          prompt: t("ai.starters.followUpEmail"),
        },
      ]
    : [
        {
          icon: Target,
          title: isVi ? "Tối ưu CV dự án" : "Resume Impact",
          prompt: t("ai.starters.generalCv"),
        },
        {
          icon: MessageSquareQuote,
          title: isVi ? "Luyện STAR Method" : "STAR Behavioral",
          prompt: t("ai.starters.generalBehavioral"),
        },
        {
          icon: BriefcaseBusiness,
          title: isVi ? "Lộ trình ôn 2 tuần" : "2-Week Plan",
          prompt: t("ai.starters.generalStrategy"),
        },
      ];

  const firstName = user?.full_name?.trim()?.split(" ").slice(-1)[0] || "";
  const userInitial = user?.full_name?.trim()?.[0]?.toUpperCase() || "U";
  const readyDocsCount = documents.filter((d) => d.status === "READY").length;

  return (
    <div className="flex h-[calc(100vh-68px)] min-h-0 overflow-hidden bg-[#f8f9fc]">
      {/* Collapsible Conversation History Drawer with centered < / > edge handle */}
      <div className="relative hidden shrink-0 md:flex">
        <aside
          className={`flex h-full flex-col overflow-hidden bg-white/85 backdrop-blur-sm transition-all duration-200 ${
            isHistoryOpen
              ? "w-[256px] border-r border-slate-200/80"
              : "w-0 border-r-0"
          }`}
        >
          <div className="flex h-full w-[256px] flex-col">
            <div className="border-b border-slate-100 p-3.5 pr-5 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {t("ai.conversationsTitle")}
                </span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                  {conversations.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCreateConversation()}
                disabled={creatingChat}
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-200/90 bg-blue-50/75 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100/80 disabled:opacity-60"
              >
                {creatingChat ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{t("ai.newChat")}</span>
              </button>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
              {loadingList ? (
                <div className="flex items-center justify-center py-10 text-xs text-slate-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-500" />
                  {t("common.loading")}
                </div>
              ) : conversations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                  {t("ai.noConversations")}
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive =
                    activeConversation?.conversation_id === conv.conversation_id;
                  const isRenaming = editingConvId === conv.conversation_id;

                  return (
                    <div
                      key={conv.conversation_id}
                      onClick={() => {
                        if (!isRenaming) {
                          loadConversationDetail(conv.conversation_id);
                        }
                      }}
                      className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 transition ${
                        isActive
                          ? "bg-blue-50/90 text-blue-950 ring-1 ring-blue-200/80"
                          : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              maxLength={200}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  saveRenameConversation(e, conv.conversation_id);
                                } else if (e.key === "Escape") {
                                  cancelRenameConversation(e);
                                }
                              }}
                              placeholder={t("ai.renamePlaceholder")}
                              className="h-7 min-w-0 flex-1 rounded-lg border border-blue-300 bg-white px-2 text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-100"
                            />
                            <button
                              type="button"
                              onClick={(e) =>
                                saveRenameConversation(e, conv.conversation_id)
                              }
                              disabled={savingRename || !editingTitle.trim()}
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelRenameConversation}
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="truncate text-[13px] font-semibold">
                            {conv.title}
                          </p>
                        )}
                        <div className="mt-1 flex items-center gap-1.5">
                          {conv.application ? (
                            <span className="inline-flex max-w-[140px] items-center gap-1 truncate rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 ring-1 ring-blue-100">
                              <BriefcaseBusiness className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">
                                {conv.application.company_name}
                              </span>
                            </span>
                          ) : null}
                          <span className="text-[10px] text-slate-400">
                            {formatShortDate(conv.updated_at)}
                          </span>
                        </div>
                      </div>

                      {!isRenaming ? (
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => startRenameConversation(e, conv)}
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-blue-100/80 hover:text-blue-600"
                            title={t("ai.renameChat")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              handleDeleteConversation(e, conv.conversation_id)
                            }
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
                            title={t("ai.deleteChat")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        <button
          type="button"
          onClick={() => setIsHistoryOpen((prev) => !prev)}
          title={isHistoryOpen ? t("ai.hideHistory") : t("ai.showHistory")}
          aria-label={isHistoryOpen ? t("ai.hideHistory") : t("ai.showHistory")}
          className={`absolute top-2.5 z-20 grid h-7 w-7 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition-all hover:scale-110 hover:border-blue-300 hover:text-blue-600 ${
            isHistoryOpen ? "-right-3.5" : "left-3"
          }`}
        >
          {isHistoryOpen ? (
            <ChevronLeft className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Main Chat Workspace */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* Clean Minimal Workspace Bar */}
        <div
          className={`flex h-[48px] items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 pr-5 backdrop-blur-sm transition-all ${
            isHistoryOpen ? "pl-6" : "pl-13"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold text-slate-900">
                  {activeConversation?.title || t("ai.welcomeTitle")}
                </h1>
                {contextApplication ? (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15">
                    <BriefcaseBusiness className="h-3 w-3" />
                    {contextApplication.company_name} ·{" "}
                    {contextApplication.position}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsKnowledgeOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-100/70"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{t("ai.knowledge.button")}</span>
              {readyDocsCount > 0 ? (
                <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {readyDocsCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => handleCreateConversation()}
              disabled={creatingChat}
              className={`${
                isHistoryOpen ? "md:hidden" : ""
              } inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700`}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>{t("ai.newChat")}</span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error ? (
          <div className="mx-auto mt-3 w-full max-w-3xl px-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          </div>
        ) : null}

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {loadingDetail ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-500" />
              {t("ai.loadingMessages")}
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center pb-6">
              <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-500/20">
                <Sparkles className="h-7 w-7" />
              </div>

              <h2 className="text-center text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {firstName
                  ? isVi
                    ? `Chào ${firstName}, ${t("ai.emptyHeading").charAt(0).toLowerCase()}${t("ai.emptyHeading").slice(1)}`
                    : `Hi ${firstName}, ${t("ai.emptyHeading").charAt(0).toLowerCase()}${t("ai.emptyHeading").slice(1)}`
                  : t("ai.emptyHeading")}
              </h2>
              <p className="mt-2 max-w-lg text-center text-sm text-slate-500">
                {t("ai.emptyDescription")}
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
                {starterCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => handleSendMessage(card.prompt)}
                      disabled={sending}
                      className="group flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                    >
                      <div className="mb-2.5 grid h-8 w-8 place-items-center rounded-xl bg-blue-50 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white">
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-xs font-bold text-slate-900">
                        {card.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                        {card.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 pb-4">
              {messages.map((msg) => {
                const isUser = msg.role === "USER";

                if (isUser) {
                  return (
                    <div
                      key={msg.message_id}
                      className="flex items-start justify-end gap-3"
                    >
                      <div className="max-w-[78%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-3 text-[14px] leading-relaxed text-white shadow-sm">
                        <div className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      </div>
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                        {userInitial}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.message_id}
                    className="group flex items-start gap-3.5"
                  >
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-sm">
                      <Sparkles className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm">
                      <MarkdownMessage content={msg.content} />

                      <MessageCitations citations={msg.metadata?.citations} />

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          {msg.model ? (
                            <span className="rounded-md bg-slate-50 px-2 py-0.5 font-medium text-slate-500">
                              {msg.model}
                            </span>
                          ) : null}
                          {msg.prompt_tokens != null &&
                          msg.completion_tokens != null ? (
                            <span>
                              {msg.prompt_tokens + msg.completion_tokens} tokens
                            </span>
                          ) : null}
                        </div>

                        <CopyButton
                          text={msg.content}
                          copyLabel={t("ai.copy")}
                          copiedLabel={t("ai.copied")}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {sending ? (
                <div className="flex items-start gap-3.5">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-sm">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                  </div>
                  <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs font-medium text-slate-500 shadow-sm">
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-blue-500 [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-blue-500 [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-blue-500" />
                    </span>
                    <span>{t("ai.thinking")}</span>
                  </div>
                </div>
              ) : null}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Unified Floating Composer Bar */}
        <div className="px-4 pb-5 pt-2 sm:px-6">
          <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm transition-all focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-100/70">
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("ai.inputPlaceholder")}
              maxLength={4000}
              disabled={sending}
              className="max-h-40 w-full resize-none bg-transparent px-2 py-1 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <ApplicationContextPicker
                  applications={applications}
                  value={
                    activeConversation
                      ? activeConversation.application_id || ""
                      : selectedApplicationId
                  }
                  onChange={(nextAppId) => {
                    setSelectedApplicationId(nextAppId);
                    if (
                      activeConversation &&
                      String(activeConversation.application_id || "") !== nextAppId
                    ) {
                      setActiveConversation(null);
                      setMessages([]);
                    }
                  }}
                  generalLabel={t("ai.generalContext")}
                  contextLabel={t("ai.contextLabel")}
                  disabled={sending}
                />

                {readyDocsCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setRagEnabled((prev) => !prev)}
                    title={t("ai.knowledge.ragToggleTitle")}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition cursor-pointer ${
                      ragEnabled
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100/70"
                        : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        ragEnabled ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    <span>
                      {ragEnabled
                        ? t("ai.knowledge.ragOn")
                        : t("ai.knowledge.ragOff")}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsKnowledgeOpen(true)}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-500 transition hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-600 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {t("ai.knowledge.addDocs")}
                    </span>
                  </button>
                )}

                {inputText.length > 0 ? (
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {inputText.length}/4000
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={sending || !inputText.trim()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                aria-label={t("ai.send")}
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {isKnowledgeOpen ? (
        <KnowledgeDrawerModal
          open={isKnowledgeOpen}
          onClose={() => setIsKnowledgeOpen(false)}
          documents={documents}
          applications={applications}
          defaultApplicationId={
            activeConversation?.application_id
              ? String(activeConversation.application_id)
              : selectedApplicationId
          }
          onDocumentUploaded={(newDoc) =>
            setDocuments((prev) => [newDoc, ...prev])
          }
          onDocumentDeleted={(deletedId) =>
            setDocuments((prev) =>
              prev.filter((doc) => doc.document_id !== deletedId)
            )
          }
        />
      ) : null}
    </div>
  );
}
