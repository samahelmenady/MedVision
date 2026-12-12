import { AlertTriangle, FileText } from "lucide-react";
import type { AnalysisResult, ImageMetadata, StoredReport } from "../../types/api";

interface ReportSectionsProps {
  report: AnalysisResult | StoredReport;
}

function ImageMetaList({ label, meta }: { label?: string; meta: ImageMetadata }) {
  return (
    <div className="rounded-xl border border-line bg-ivory/75 p-4 text-xs">
      {label && (
        <p className="mb-2 font-semibold uppercase tracking-wide text-plum">
          {label}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        <div>
          <dt className="text-mute">File</dt>
          <dd className="truncate font-medium text-ink" title={meta.filename}>
            {meta.filename}
          </dd>
        </div>
        <div>
          <dt className="text-mute">Format</dt>
          <dd className="font-medium text-ink">{meta.format}</dd>
        </div>
        <div>
          <dt className="text-mute">Dimensions</dt>
          <dd className="font-medium text-ink">
            {meta.width} × {meta.height} px
          </dd>
        </div>
        {meta.modality && (
          <div>
            <dt className="text-mute">Modality</dt>
            <dd className="font-medium text-ink">{meta.modality}</dd>
          </div>
        )}
        {meta.photometric_interpretation && (
          <div>
            <dt className="text-mute">Photometric</dt>
            <dd className="font-medium text-ink">
              {meta.photometric_interpretation}
            </dd>
          </div>
        )}
        {meta.window_center != null && meta.window_width != null && (
          <div>
            <dt className="text-mute">Window C / W</dt>
            <dd className="font-medium text-ink">
              {meta.window_center} / {meta.window_width}
            </dd>
          </div>
        )}
        {meta.rescale_applied && (
          <div>
            <dt className="text-mute">Rescale</dt>
            <dd className="font-medium text-ink">Applied</dd>
          </div>
        )}
        {meta.monochrome1_inverted && (
          <div>
            <dt className="text-mute">Polarity invert</dt>
            <dd className="font-medium text-ink">Inverted</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function ReportSections({ report }: ReportSectionsProps) {
  const sectionEntries = Object.entries(report.sections);

  return (
    <div className="space-y-5">
      {report.warnings.length > 0 && (
        <div
          role="note"
          className="rounded-xl border border-mauve/60 bg-lav/70 px-4 py-3 text-xs text-ink space-y-1"
        >
          <p className="flex items-center gap-1.5 font-semibold text-plum">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Warnings</span>
          </p>
          <ul className="list-disc pl-5 space-y-0.5 text-mute">
            {report.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {report.comparison_metadata && (
        <section className="rounded-xl border border-line bg-lav/45 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-plum" />
            <h4 className="font-serif text-[21px] font-light text-plum">
              Two-image technical comparison
            </h4>
          </div>
          <dl className="grid gap-2 text-xs">
            {Object.entries(report.comparison_metadata.technical_differences).map(
              ([key, val]) => (
                <div
                  key={key}
                  className="rounded-lg border border-line bg-white/80 px-3 py-2"
                >
                  <dt className="font-semibold capitalize text-plum">
                    {key.replace(/_/g, " ")}
                  </dt>
                  <dd className="mt-0.5 text-ink">{val}</dd>
                </div>
              )
            )}
          </dl>
          <div className="grid gap-3 md:grid-cols-2">
            <ImageMetaList
              label="Current image"
              meta={report.comparison_metadata.current_image}
            />
            <ImageMetaList
              label="Prior image"
              meta={report.comparison_metadata.prior_image}
            />
          </div>
        </section>
      )}

      {sectionEntries.length > 0 ? (
        <div className="space-y-4">
          {sectionEntries.map(([heading, content], index) => {
            const num = String(index + 1).padStart(2, "0");
            return (
              <section
                key={heading}
                className="rounded-xl border border-line/75 bg-white/80 p-4"
              >
                <h3 className="mb-1.5 font-sans text-[15px] font-bold text-plum">
                  {num} / {heading}
                </h3>
                <div className="max-w-[68ch] whitespace-pre-wrap text-[14.5px] leading-[1.68] text-ink">
                  {content}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="max-w-[68ch] whitespace-pre-wrap text-[15px] leading-[1.65] text-ink">
          {report.raw_text}
        </div>
      )}

      {!report.comparison_metadata && (
        <ImageMetaList label="Image metadata" meta={report.image_metadata} />
      )}

      <p className="border-t border-line pt-4 text-xs text-mute">
        {report.disclaimer}
      </p>
    </div>
  );
}
