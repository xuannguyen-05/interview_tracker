import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, ChevronDown, FileText } from "lucide-react";

export default function MessageCitations({ citations }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(null);

  if (!Array.isArray(citations) || citations.length === 0) {
    return null;
  }

  const activeCitation =
    selectedIndex !== null ? citations[selectedIndex] : null;

  return (
    <div className="mt-3 rounded-xl border border-blue-100/90 bg-blue-50/40 px-3 py-2">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-semibold text-blue-700"
      >
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-blue-600" />
          {t("ai.knowledge.sourcesCount", { count: citations.length })}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-blue-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {citations.map((item, idx) => {
              const isSelected = selectedIndex === idx;
              const matchPercent =
                typeof item.similarity === "number"
                  ? Math.round(item.similarity * 100)
                  : null;

              return (
                <button
                  key={`${item.chunk_id || idx}-${idx}`}
                  type="button"
                  onClick={() =>
                    setSelectedIndex((prev) => (prev === idx ? null : idx))
                  }
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition ${
                    isSelected
                      ? "border-blue-400 bg-blue-600 text-white shadow-sm"
                      : "border-blue-200/80 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  <FileText className="h-3 w-3 shrink-0" />
                  <span className="truncate font-medium">
                    [{item.source_index || idx + 1}] {item.document_title || item.file_name}
                  </span>
                  {item.page ? (
                    <span className="shrink-0 opacity-80">
                      · {t("ai.knowledge.pageShort", { page: item.page })}
                    </span>
                  ) : null}
                  {matchPercent !== null ? (
                    <span className="shrink-0 rounded px-1 text-[10px] font-semibold opacity-90">
                      {matchPercent}%
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {activeCitation?.excerpt ? (
            <div className="rounded-lg border border-blue-100 bg-white px-3 py-2 text-xs leading-relaxed text-slate-600">
              <p className="mb-1 text-[11px] font-semibold text-slate-800">
                {activeCitation.document_title || activeCitation.file_name}
                {activeCitation.page
                  ? ` — ${t("ai.knowledge.pageShort", { page: activeCitation.page })}`
                  : ""}
              </p>
              <p className="whitespace-pre-line">{activeCitation.excerpt}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
