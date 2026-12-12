import type { ReactNode } from "react";
import { AlertTriangle, FileText } from "lucide-react";
import type { AnalysisResult, ImageMetadata, StoredReport } from "../../types/api";

interface ReportDocumentViewProps {
  report: AnalysisResult | StoredReport;
}

function stripMarkdownTokens(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`(.+?)`/g, "$1")
    .replace(/^[-*•#\d.)\s]+/, "")
    .trim();
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={keyIdx++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={keyIdx++}
          className="rounded bg-[#f4eff2] px-1 py-0.5 font-mono text-[12px] text-plum"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function FormattedMarkdown({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: { ordered: boolean; content: string }[] = [];
  let keyIdx = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={keyIdx++}
        className={`my-1.5 space-y-1 pl-5 text-[13.5px] leading-[1.6] text-ink/90 ${
          isOrdered ? "list-decimal" : "list-disc"
        }`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item.content)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, content: bulletMatch[1] });
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, content: orderedMatch[1] });
      continue;
    }

    flushList();
    blocks.push(
      <p key={keyIdx++} className="text-[13.5px] leading-[1.6] text-ink/90">
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  }
  flushList();

  return <div className="space-y-2">{blocks}</div>;
}

function getPrimaryHighlight(report: AnalysisResult | StoredReport): {
  label: string;
  headline: string;
  detail: string | null;
} {
  const impression =
    report.structured_sections?.impression ||
    report.sections["Impression"] ||
    report.sections["IMPRESSION"];
  const differential =
    report.structured_sections?.differential_diagnosis ||
    report.sections["Differential Diagnosis"];
  const findings =
    report.structured_sections?.findings ||
    report.sections["Findings"] ||
    report.sections["FINDINGS"];

  const sourceText = (impression || differential || findings || report.raw_text || "").trim();
  const modeTitle = report.analysis_type
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

  if (!sourceText) {
    return {
      label: "Primary impression",
      headline: `${modeTitle} Summary`,
      detail: null,
    };
  }

  const cleanLines = sourceText
    .split(/\r?\n/)
    .map(stripMarkdownTokens)
    .filter(Boolean);

  const sentences = (cleanLines[0] ?? "").split(/(?<=[.!?])\s+/).filter(Boolean);
  const firstSentence = sentences[0] ?? cleanLines[0] ?? "";
  const remaining = cleanLines
    .join(" ")
    .slice(firstSentence.length)
    .trim();

  if (!remaining) {
    return {
      label: impression ? "Primary impression" : "Primary finding",
      headline: `${modeTitle} Summary`,
      detail: null,
    };
  }

  // Keep a complete short phrase without cutting mid-word with "..."
  let headline = firstSentence;
  if (headline.length > 90) {
    const clauses = headline.split(/[;:—–]|,\s+/).filter((c) => c.trim().length > 0);
    if (clauses[0] && clauses[0].trim().length <= 90) {
      headline = clauses[0].trim();
    } else {
      const words = headline.split(/\s+/);
      let short = "";
      for (const word of words) {
        if ((short + " " + word).trim().length > 80) break;
        short = (short + " " + word).trim();
      }
      headline = short || `${modeTitle} Summary`;
    }
  }

  const secondSentence = remaining.split(/(?<=[.!?])\s+/)[0] ?? "";
  const detail = secondSentence || null;

  return {
    label: impression ? "Primary impression" : "Primary finding",
    headline: headline || `${modeTitle} Summary`,
    detail,
  };
}

function formatStudyLabel(meta: ImageMetadata): string {
  const parts: string[] = [];
  if (meta.modality) parts.push(meta.modality);
  if (meta.format) parts.push(meta.format);
  parts.push(`${meta.width}×${meta.height}`);
  return parts.join(" · ");
}

export function ReportDocumentView({ report }: ReportDocumentViewProps) {
  const sectionEntries = Object.entries(report.sections);
  const highlight = getPrimaryHighlight(report);
  const isComparison =
    Boolean(report.comparison_metadata) || report.analysis_type === "comparison";
  const shortId = `MV-${report.report_id.slice(0, 8).toUpperCase()}`;

  return (
    <article className="mx-auto w-full max-w-[640px] rounded-[4px] border border-line/90 border-t-[6px] border-t-plum2 bg-white text-ink shadow-[0_2px_14px_rgba(82,48,72,0.14)]">
      <div className="px-6 py-6 sm:px-8 sm:py-7">
        {/* Document Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rose/85 bg-gradient-to-br from-white via-ivory to-lav p-1">
              <img
                src="/medvision-logo.png"
                alt="MedVision logo"
                className="medvision-mark h-full w-full rounded-full object-contain"
              />
            </span>
            <div>
              <div className="font-sans text-[21px] font-bold leading-tight tracking-[-0.02em] text-ink">
                MedVision
              </div>
              <div className="text-[11px] font-medium text-mute">
                Multimodal imaging intelligence
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[12px] font-bold text-ink/85">
              AI-generated report
            </div>
            <div className="text-[11px] text-mute">
              {report.backend_used === "mock"
                ? "Demonstration only"
                : "Research & educational use"}
            </div>
          </div>
        </header>

        {/* Report Title */}
        <div className="mt-5 mb-3.5">
          <h1 className="font-sans text-[27px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {isComparison ? "Comparison report" : "Medical imaging report"}
          </h1>
        </div>

        {report.clinical_context && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {report.clinical_context.age != null && (
              <span className="rounded-full border border-line bg-[#f7f5f3] px-2.5 py-0.5 text-xs text-ink">
                Age: {report.clinical_context.age}
              </span>
            )}
            {report.clinical_context.sex && (
              <span className="rounded-full border border-line bg-[#f7f5f3] px-2.5 py-0.5 text-xs text-ink">
                Sex: {report.clinical_context.sex}
              </span>
            )}
            {report.clinical_context.symptoms && (
              <span className="rounded-full border border-line bg-[#f7f5f3] px-2.5 py-0.5 text-xs text-ink">
                Symptoms: {report.clinical_context.symptoms}
              </span>
            )}
            {report.clinical_context.clinical_history && (
              <span className="rounded-full border border-line bg-[#f7f5f3] px-2.5 py-0.5 text-xs text-ink">
                History: {report.clinical_context.clinical_history}
              </span>
            )}
            {report.clinical_context.examination_notes && (
              <span className="rounded-full border border-line bg-[#f7f5f3] px-2.5 py-0.5 text-xs text-ink">
                Notes: {report.clinical_context.examination_notes}
              </span>
            )}
          </div>
        )}

        {/* Metadata Summary Strip */}
        <dl className="grid grid-cols-1 gap-3 bg-[#f7f5f3] p-3 text-[13px] font-bold sm:grid-cols-3">
          <div>
            <dt className="mb-1 text-[11px] font-normal text-mute">Study</dt>
            <dd className="truncate text-ink" title={report.image_metadata.filename}>
              {formatStudyLabel(report.image_metadata)}
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-[11px] font-normal text-mute">Report ID</dt>
            <dd className="font-mono text-ink">{shortId}</dd>
          </div>
          <div>
            <dt className="mb-1 text-[11px] font-normal text-mute">Status</dt>
            <dd className="text-plum2">
              {report.backend_used === "mock"
                ? "Demo output only"
                : "Unverified AI output"}
            </dd>
          </div>
        </dl>

        {/* Primary Highlight Box */}
        <section className="mt-4 border-l-4 border-plum2 bg-[#ede5eb] px-4 py-3.5">
          <p className="text-[11px] font-bold text-plum2">{highlight.label}</p>
          <p className="mt-1.5 font-sans text-[22px] font-bold leading-snug tracking-[-0.015em] text-ink">
            {highlight.headline}
          </p>
          {highlight.detail && (
            <p className="mt-1.5 text-[13px] leading-relaxed text-mute">{highlight.detail}</p>
          )}
        </section>

        {/* Warnings if any */}
        {report.warnings.length > 0 && (
          <div
            role="note"
            className="mt-4 rounded-lg border border-mauve/60 bg-[#f7f5f3] px-3.5 py-2.5 text-xs text-ink"
          >
            <p className="flex items-center gap-1.5 font-semibold text-plum">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Warnings</span>
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-mute">
              {report.warnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Comparison Metadata if present */}
        {report.comparison_metadata && (
          <section className="mt-4 rounded-lg border border-line bg-[#f7f5f3] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-plum">
              <FileText className="h-3.5 w-3.5" />
              <span>Two-image technical comparison</span>
            </div>
            <dl className="grid gap-2 text-xs">
              {Object.entries(report.comparison_metadata.technical_differences).map(
                ([key, val]) => (
                  <div
                    key={key}
                    className="rounded-md border border-line bg-white px-3 py-2"
                  >
                    <dt className="font-semibold capitalize text-plum">
                      {key.replace(/_/g, " ")}
                    </dt>
                    <dd className="mt-0.5 text-ink">{val}</dd>
                  </div>
                )
              )}
            </dl>
          </section>
        )}

        {/* Numbered Report Sections with Formatted Markdown */}
        <div className="mt-5 space-y-4">
          {sectionEntries.length > 0 ? (
            sectionEntries.map(([heading, content], index) => {
              const num = String(index + 1).padStart(2, "0");
              return (
                <section key={heading}>
                  <h2 className="mb-1.5 font-sans text-[15px] font-bold text-plum2">
                    {num} / {heading}
                  </h2>
                  <FormattedMarkdown text={content} />
                </section>
              );
            })
          ) : (
            <section>
              <h2 className="mb-1.5 font-sans text-[15px] font-bold text-plum2">
                01 / Analysis Output
              </h2>
              <FormattedMarkdown text={report.raw_text} />
            </section>
          )}
        </div>

        {/* Image Technical Metadata */}
        {!report.comparison_metadata && (
          <section className="mt-5 rounded-md border border-line/80 bg-[#f7f5f3] px-3.5 py-2.5 text-[11.5px]">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-mute">
              <span>
                File: <strong className="font-medium text-ink">{report.image_metadata.filename}</strong>
              </span>
              <span>
                Format: <strong className="font-medium text-ink">{report.image_metadata.format}</strong>
              </span>
              <span>
                Dimensions:{" "}
                <strong className="font-medium text-ink">
                  {report.image_metadata.width} × {report.image_metadata.height} px
                </strong>
              </span>
              {report.image_metadata.modality && (
                <span>
                  Modality: <strong className="font-medium text-ink">{report.image_metadata.modality}</strong>
                </span>
              )}
              {report.image_metadata.photometric_interpretation && (
                <span>
                  Photometric:{" "}
                  <strong className="font-medium text-ink">
                    {report.image_metadata.photometric_interpretation}
                  </strong>
                </span>
              )}
            </div>
          </section>
        )}

        {/* Document Footer */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-mute">
          <span>Generated by MedVision | {report.disclaimer}</span>
          <span className="font-mono font-semibold">01</span>
        </footer>
      </div>
    </article>
  );
}
