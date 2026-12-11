import { AlertTriangle, ShieldAlert } from "lucide-react";

import type { AnalysisResult, StoredReport } from "../../types/api";

const PREFERRED_SECTION_ORDER = [
  "Overview",
  "Technique",
  "Comparison",
  "Anatomy",
  "Findings",
  "Observations",
  "Impression",
  "Impressions",
  "Differential Diagnosis",
  "Differential",
  "Assessment",
  "Summary",
  "Recommendations",
  "Recommendation",
  "Plan",
  "Limitations",
  "Limitation",
];

function orderSections(sections: Record<string, string>): Array<[string, string]> {
  return Object.entries(sections).sort(([a], [b]) => {
    const idxA = PREFERRED_SECTION_ORDER.findIndex((item) => item.toLowerCase() === a.toLowerCase());
    const idxB = PREFERRED_SECTION_ORDER.findIndex((item) => item.toLowerCase() === b.toLowerCase());
    if (idxA === -1 && idxB === -1) return 0;
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });
}

function renderSectionBody(content: string) {
  const lines = content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const bulletLines = lines.filter((line) => /^([-*•]|\d+\.)\s+/.test(line));
  if (bulletLines.length === lines.length && lines.length > 0) {
    return (
      <ul className="space-y-2 text-sm leading-relaxed text-ink">
        {lines.map((line, index) => {
          const clean = line.replace(/^([-*•]|\d+\.)\s+/, "");
          return (
            <li key={index} className="flex gap-3">
              <span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-soft shrink-0" />
              <span>{clean}</span>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="space-y-2 text-sm leading-relaxed text-ink whitespace-pre-line">{content}</div>
  );
}

interface ReportSectionsProps {
  report: AnalysisResult | StoredReport;
}

export function ReportSections({ report }: ReportSectionsProps) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-2xl leading-tight capitalize">
            {report.comparison_metadata
              ? "Comparison report"
              : `${report.analysis_type.replace("_", " ")} report`}
          </h2>
          <p className="text-xs text-mute mt-1.5">
            {report.comparison_metadata
              ? `${report.comparison_metadata.current_image.filename} vs ${report.comparison_metadata.prior_image.filename}`
              : report.image_metadata.filename}{" "}
            · {new Date(report.created_at).toLocaleString()}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
            report.backend_used === "mock" ? "bg-peach text-plum" : "bg-lilac text-plum"
          }`}
        >
          {report.backend_used === "mock"
            ? "Mock · Non-diagnostic"
            : `${report.backend_used} · ${report.model_id}`}
        </span>
      </div>

      <div className="mt-4 rounded-2xl bg-cream border border-line px-4 py-3 text-xs text-mute flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-plum shrink-0 mt-0.5" />
        <p className="leading-relaxed">{report.disclaimer}</p>
      </div>

      {(report.truncated || report.warnings.length > 0) && (
        <div
          role="status"
          className="mt-4 rounded-2xl bg-peach/65 border border-plum/20 px-4 py-3 text-xs text-ink"
        >
          <div className="flex items-center gap-2 font-semibold text-plum mb-1">
            <AlertTriangle className="w-4 h-4" />
            <span>{report.truncated ? "Output truncated before completion" : "Warnings"}</span>
          </div>
          <ul className="space-y-1 pl-6 list-disc">
            {report.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-mute mb-1.5">
          Clinical query
        </h3>
        <p className="text-sm text-ink bg-cream/70 border border-line rounded-xl px-3.5 py-2.5 leading-relaxed">
          {report.query}
        </p>
      </div>

      {report.clinical_context && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-mute mb-1.5">
            Clinical context provided
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            {report.clinical_context.age !== null && report.clinical_context.age !== undefined && (
              <span className="rounded-full bg-cream border border-line px-3 py-1">
                Age: {report.clinical_context.age}
              </span>
            )}
            {report.clinical_context.sex && (
              <span className="rounded-full bg-cream border border-line px-3 py-1 capitalize">
                Sex: {report.clinical_context.sex}
              </span>
            )}
            {report.clinical_context.symptoms && (
              <span className="rounded-full bg-cream border border-line px-3 py-1">
                Symptoms: {report.clinical_context.symptoms}
              </span>
            )}
            {report.clinical_context.clinical_history && (
              <span className="rounded-full bg-cream border border-line px-3 py-1">
                History: {report.clinical_context.clinical_history}
              </span>
            )}
            {report.clinical_context.examination_notes && (
              <span className="rounded-full bg-cream border border-line px-3 py-1">
                Exam: {report.clinical_context.examination_notes}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 space-y-5">
        {orderSections(report.sections).map(([heading, content], index) => {
          const isImpression = heading.toLowerCase().includes("impression");
          const isLimitations = heading.toLowerCase().includes("limitation");
          return (
            <div key={heading} className={index > 0 ? "pt-5 border-t border-line" : undefined}>
              <h3 className="text-[15px] font-semibold mb-2.5">{heading}</h3>
              {isImpression ? (
                <div className="rounded-2xl bg-lilac px-4 py-3.5 text-sm leading-relaxed text-ink">
                  {renderSectionBody(content)}
                </div>
              ) : isLimitations ? (
                <div className="rounded-2xl bg-cream border border-line px-4 py-3 text-sm leading-relaxed text-mute">
                  {renderSectionBody(content)}
                </div>
              ) : (
                renderSectionBody(content)
              )}
            </div>
          );
        })}
      </div>

      {report.comparison_metadata && (
        <div className="mt-6 pt-5 border-t border-line">
          <h3 className="text-[13px] font-semibold text-mute mb-2.5">
            Two-image technical comparison
          </h3>
          <dl className="grid grid-cols-2 gap-2.5 text-xs bg-cream border border-line rounded-2xl p-3.5">
            {Object.entries(report.comparison_metadata.technical_differences).map(([k, v]) => (
              <div key={k}>
                <dt className="text-mute capitalize">{k.replace("_", " ")}</dt>
                <dd className="font-medium mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="mt-6 pt-5 border-t border-line">
        <h3 className="text-[13px] font-semibold text-mute mb-2.5">Image & processing metadata</h3>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-cream border border-line rounded-2xl p-3.5">
          <div>
            <dt className="text-mute">Format</dt>
            <dd className="font-medium mt-0.5">{report.image_metadata.format}</dd>
          </div>
          <div>
            <dt className="text-mute">Processed size</dt>
            <dd className="font-medium mt-0.5">
              {report.image_metadata.width} × {report.image_metadata.height} px
            </dd>
          </div>
          <div>
            <dt className="text-mute">Original size</dt>
            <dd className="font-medium mt-0.5">
              {report.image_metadata.original_width} × {report.image_metadata.original_height} px
            </dd>
          </div>
          {report.image_metadata.modality && (
            <div>
              <dt className="text-mute">Modality</dt>
              <dd className="font-medium mt-0.5">{report.image_metadata.modality}</dd>
            </div>
          )}
          {report.image_metadata.photometric_interpretation && (
            <div>
              <dt className="text-mute">Photometric</dt>
              <dd className="font-medium mt-0.5">
                {report.image_metadata.photometric_interpretation}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-mute">Frames / Channels</dt>
            <dd className="font-medium mt-0.5">
              {report.image_metadata.num_frames} / {report.image_metadata.samples_per_pixel}
            </dd>
          </div>
          {report.image_metadata.format === "DICOM" && (
            <>
              <div>
                <dt className="text-mute">Rescale LUT</dt>
                <dd className="font-medium mt-0.5">
                  {report.image_metadata.rescale_applied ? "Applied" : "None"}
                </dd>
              </div>
              <div>
                <dt className="text-mute">MONOCHROME1 inverted</dt>
                <dd className="font-medium mt-0.5">
                  {report.image_metadata.monochrome1_inverted ? "Yes" : "No"}
                </dd>
              </div>
              {report.image_metadata.window_center !== null && (
                <div>
                  <dt className="text-mute">Window C / W</dt>
                  <dd className="font-medium mt-0.5">
                    {report.image_metadata.window_center} / {report.image_metadata.window_width}
                  </dd>
                </div>
              )}
            </>
          )}
        </dl>
      </div>
    </div>
  );
}
