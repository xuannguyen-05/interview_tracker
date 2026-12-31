import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteDocumentApi,
  searchKnowledgeApi,
  uploadDocumentApi,
} from "@/services/knowledgeService";
import { getErrorMessage } from "@/utils/getErrorMessage";

const DOC_TYPES = ["RESUME", "JD", "PREP_DOC", "OTHER"];

function formatFileSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function CompactDropdown({
  icon: Icon,
  value,
  options,
  onChange,
  highlighted = false,
  maxWidthClass = "max-w-[220px]",
  menuWidthClass = "w-56",
  ariaLabel,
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

  const selectedOption =
    options.find((opt) => String(opt.value) === String(value)) || options[0];

  return (
    <div ref={containerRef} className="relative inline-flex max-w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`inline-flex h-8 ${maxWidthClass} items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition cursor-pointer ${
          highlighted
            ? "border-blue-200/90 bg-blue-50/80 text-blue-700 hover:border-blue-300 hover:bg-blue-50"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
        }`}
      >
        {Icon ? (
          <Icon
            className={`h-3.5 w-3.5 shrink-0 ${
              highlighted ? "text-blue-600" : "text-slate-400"
            }`}
          />
        ) : null}
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            highlighted ? "text-blue-500" : "text-slate-400"
          } ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute left-0 top-full z-30 mt-1.5 ${menuWidthClass} max-w-[calc(100vw-3rem)] rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5`}
        >
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {options.map((option) => {
              const isSelected = String(option.value) === String(value);

              return (
                <button
                  key={option.value || "__empty"}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                    isSelected
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate leading-tight">{option.label}</p>
                    {option.sublabel ? (
                      <p
                        className={`truncate text-[11px] font-normal leading-tight ${
                          isSelected ? "text-blue-600/80" : "text-slate-400"
                        }`}
                      >
                        {option.sublabel}
                      </p>
                    ) : null}
                  </div>
                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function KnowledgeDrawerModal({
  open,
  onClose,
  documents,
  applications,
  defaultApplicationId,
  onDocumentUploaded,
  onDocumentDeleted,
}) {
  const { t } = useTranslation();

  const [selectedFile, setSelectedFile] = useState(null);
  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState("RESUME");
  const [applicationId, setApplicationId] = useState(defaultApplicationId || "");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");

  // Optional live semantic search tester right inside the Knowledge modal
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null);

  if (!open) return null;

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setError("");
    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, ""));
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    if (!selectedFile || uploading) {
      setError(t("ai.knowledge.fileRequired"));
      return;
    }

    try {
      setUploading(true);
      setError("");

      const formData = new FormData();
      formData.append("file", selectedFile);
      if (title.trim()) formData.append("title", title.trim());
      formData.append("doc_type", docType);
      if (applicationId) formData.append("application_id", applicationId);

      const res = await uploadDocumentApi(formData);
      onDocumentUploaded(res.data);

      setSelectedFile(null);
      setTitle("");
    } catch (err) {
      setError(getErrorMessage(err, t("ai.knowledge.uploadError")));
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(documentId) {
    if (deletingId) return;
    if (!window.confirm(t("ai.knowledge.deleteConfirm"))) return;

    try {
      setDeletingId(documentId);
      setError("");
      await deleteDocumentApi(documentId);
      onDocumentDeleted(documentId);
    } catch (err) {
      setError(getErrorMessage(err, t("ai.knowledge.deleteError")));
    } finally {
      setDeletingId(null);
    }
  }

  async function handleTestSearch(event) {
    event.preventDefault();
    const q = searchQuery.trim();
    if (!q || searching) return;

    try {
      setSearching(true);
      setError("");
      const res = await searchKnowledgeApi({
        query: q,
        ...(applicationId ? { application_id: Number(applicationId) } : {}),
        top_n: 4,
      });
      setSearchResults(res.data);
    } catch (err) {
      setError(getErrorMessage(err, t("ai.knowledge.searchError")));
    } finally {
      setSearching(false);
    }
  }

  const docTypeOptions = DOC_TYPES.map((typeKey) => ({
    value: typeKey,
    label: t(`ai.knowledge.types.${typeKey}`),
  }));

  const applicationOptions = [
    { value: "", label: t("ai.knowledge.globalDoc") },
    ...applications.map((app) => ({
      value: String(app.application_id),
      label: `${app.company_name} — ${app.position}`,
      sublabel: app.position,
    })),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t("ai.knowledge.title")}
              </h2>
              <p className="text-xs text-slate-500">
                {t("ai.knowledge.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          {/* Upload PDF Card */}
          <form
            onSubmit={handleUpload}
            className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/35 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                {t("ai.knowledge.uploadHeading")}
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                PDF ≤ 5MB
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-blue-300 bg-white px-3.5 py-2.5 text-xs transition hover:border-blue-500 hover:bg-blue-50/40">
                <div className="flex min-w-0 items-center gap-2 text-slate-600">
                  <Upload className="h-4 w-4 shrink-0 text-blue-600" />
                  <span className="truncate font-medium">
                    {selectedFile
                      ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                      : t("ai.knowledge.choosePdf")}
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-600">
                  {t("ai.knowledge.browse")}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {selectedFile ? (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  title="Clear file"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {/* Full-width Title input so placeholder never truncates */}
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("ai.knowledge.titlePlaceholder")}
              maxLength={200}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            {/* Compact auto-fitting metadata pills */}
            <div className="flex flex-wrap items-center gap-2">
              <CompactDropdown
                icon={FileText}
                value={docType}
                options={docTypeOptions}
                onChange={setDocType}
                maxWidthClass="max-w-full"
                menuWidthClass="w-52"
              />

              <CompactDropdown
                icon={BriefcaseBusiness}
                value={applicationId}
                options={applicationOptions}
                onChange={setApplicationId}
                highlighted={Boolean(applicationId)}
                maxWidthClass="max-w-full sm:max-w-[340px]"
                menuWidthClass="w-72"
              />
            </div>

            {/* Dedicated footer with hint on left & primary Upload CTA anchored at bottom-right */}
            <div className="flex flex-col gap-3 border-t border-blue-100/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex-1 text-[11px] leading-relaxed text-slate-500">
                {t("ai.knowledge.autoSyncHint")}
              </p>

              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-end rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 sm:self-auto"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t("ai.knowledge.indexing")}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t("ai.knowledge.uploadButton")}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Documents List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t("ai.knowledge.listHeading", { count: documents.length })}
              </h3>
            </div>

            {documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-400">
                {t("ai.knowledge.emptyList")}
              </div>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.document_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 transition hover:border-blue-200"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            {doc.title}
                          </p>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {t(`ai.knowledge.types.${doc.doc_type}`)}
                          </span>
                          {doc.status === "READY" ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {doc.chunk_count} chunks
                            </span>
                          ) : doc.status === "FAILED" ? (
                            <span
                              title={doc.error_message || ""}
                              className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
                            >
                              FAILED
                            </span>
                          ) : (
                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                              PROCESSING
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-400">
                          {doc.file_name}
                          {doc.application
                            ? ` · ${doc.application.company_name} (${doc.application.position})`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {doc.file_url ? (
                        <a
                          href={doc.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-600"
                          title={t("ai.knowledge.openFile")}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => handleDelete(doc.document_id)}
                        disabled={deletingId === doc.document_id}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        title={t("ai.knowledge.deleteDoc")}
                      >
                        {deletingId === doc.document_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Semantic Search Live Tester */}
          {documents.some((d) => d.status === "READY") ? (
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t("ai.knowledge.testSearchHeading")}
              </h3>
              <form onSubmit={handleTestSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("ai.knowledge.testSearchPlaceholder")}
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="submit"
                  disabled={searching || !searchQuery.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                >
                  {searching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{t("ai.knowledge.testSearchBtn")}</span>
                </button>
              </form>

              {searchResults ? (
                <div className="space-y-1.5">
                  {searchResults.chunks?.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {t("ai.knowledge.noMatches")}
                    </p>
                  ) : (
                    searchResults.chunks?.map((chunk) => (
                      <div
                        key={chunk.chunk_id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
                      >
                        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-blue-700">
                          <span>
                            {chunk.document_title}
                            {chunk.metadata?.page
                              ? ` · ${t("ai.knowledge.pageShort", {
                                  page: chunk.metadata.page,
                                })}`
                              : ""}
                          </span>
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px]">
                            {Math.round(chunk.similarity * 100)}%
                          </span>
                        </div>
                        <p className="line-clamp-3 text-slate-600">
                          {chunk.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
