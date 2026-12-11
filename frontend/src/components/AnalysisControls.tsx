import { useState } from "react";
import { ChevronDown, Info, RotateCcw, Sparkles } from "lucide-react";

import { ANALYSIS_MODE_OPTIONS, getModeOption } from "../constants/analysisModes";
import type { WorkspaceStatus } from "../hooks/useAnalysisWorkspace";
import type { AnalysisType, ClinicalContext, ClinicalSex } from "../types/api";

interface AnalysisControlsProps {
  analysisType: AnalysisType;
  query: string;
  queryEdited: boolean;
  clinicalContext: ClinicalContext;
  hasCurrentImage: boolean;
  hasPriorImage: boolean;
  status: WorkspaceStatus;
  statusText: string;
  onSelectMode: (mode: AnalysisType) => void;
  onChangeQuery: (value: string) => void;
  onChangeClinicalContext: (next: ClinicalContext) => void;
  onResetQuery: () => void;
  onAnalyze: () => void;
  onClear: () => void;
}

export function AnalysisControls({
  analysisType,
  query,
  queryEdited,
  clinicalContext,
  hasCurrentImage,
  hasPriorImage,
  status,
  statusText,
  onSelectMode,
  onChangeQuery,
  onChangeClinicalContext,
  onResetQuery,
  onAnalyze,
  onClear,
}: AnalysisControlsProps) {
  const [contextOpen, setContextOpen] = useState(false);

  const activeOption = getModeOption(analysisType);
  const isRunning = status === "running";
  const isComparison = analysisType === "comparison";
  const imagesReady = isComparison ? hasCurrentImage && hasPriorImage : hasCurrentImage;
  const canAnalyze = imagesReady && query.trim().length > 0 && !isRunning;

  const hasContextValues = Boolean(
    clinicalContext.age !== null && clinicalContext.age !== undefined ||
      clinicalContext.sex ||
      clinicalContext.symptoms?.trim() ||
      clinicalContext.clinical_history?.trim() ||
      clinicalContext.examination_notes?.trim()
  );

  const inputClass =
    "h-9 w-full rounded-xl bg-white border border-line px-3 text-xs text-ink placeholder:text-mute/70 focus:border-plum focus:outline-none focus:ring-2 focus:ring-plum/15";

  return (
    <section
      aria-label="Analysis controls"
      className="bg-white border border-line rounded-[20px] shadow-[0_1px_2px_rgba(37,30,36,.04)] p-5"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[15px] font-semibold">Analysis</h2>
          <p className="text-xs text-mute mt-0.5">{activeOption.description}</p>
        </div>
        {isRunning && (
          <span role="status" className="text-xs font-medium text-plum shrink-0">
            {statusText || "Analyzing…"}
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label="Analysis mode"
        className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 bg-lilac rounded-xl"
      >
        {ANALYSIS_MODE_OPTIONS.map((option) => {
          const selected = analysisType === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              title={option.label}
              onClick={() => onSelectMode(option.value)}
              className={`rounded-lg px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap truncate transition-colors ${
                selected
                  ? "bg-white text-plum shadow-[0_1px_2px_rgba(37,30,36,.14)]"
                  : "text-mute hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {activeOption.helperNote && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-cream border border-line px-3 py-2 text-xs text-mute">
          <Info className="w-3.5 h-3.5 text-plum shrink-0 mt-0.5" />
          <span>{activeOption.helperNote}</span>
        </div>
      )}

      <div className="mt-3">
        <button
          type="button"
          aria-expanded={contextOpen}
          onClick={() => setContextOpen((prev) => !prev)}
          className="w-full flex items-center justify-between rounded-xl border border-line bg-cream/70 hover:bg-lilac/50 px-3 py-2 text-xs font-medium text-ink transition-colors"
        >
          <span className="flex items-center gap-2">
            <span>Clinical context (optional)</span>
            {hasContextValues && (
              <span className="rounded-full bg-lilac text-plum px-2 py-0.5 text-[10px] font-semibold">
                Active
              </span>
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-mute transition-transform ${contextOpen ? "rotate-180" : ""}`}
          />
        </button>

        {contextOpen && (
          <div className="mt-2 rounded-xl border border-line bg-cream/50 p-3 space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-[84px_124px_1fr] gap-2">
              <input
                aria-label="Age"
                type="number"
                min={0}
                max={120}
                placeholder="Age"
                className={inputClass}
                value={clinicalContext.age ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeClinicalContext({
                    ...clinicalContext,
                    age: val === "" ? null : Number(val),
                  });
                }}
              />
              <select
                aria-label="Sex"
                className={inputClass}
                value={clinicalContext.sex ?? ""}
                onChange={(e) =>
                  onChangeClinicalContext({
                    ...clinicalContext,
                    sex: (e.target.value || null) as ClinicalSex | null,
                  })
                }
              >
                <option value="">Sex</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
                <option value="unspecified">Unspecified</option>
              </select>
              <input
                aria-label="Symptoms"
                placeholder="Symptoms (non-identifying)"
                maxLength={500}
                className={`${inputClass} col-span-2 sm:col-span-1`}
                value={clinicalContext.symptoms ?? ""}
                onChange={(e) =>
                  onChangeClinicalContext({ ...clinicalContext, symptoms: e.target.value })
                }
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <input
                aria-label="Relevant clinical history"
                placeholder="Relevant clinical history"
                maxLength={1000}
                className={inputClass}
                value={clinicalContext.clinical_history ?? ""}
                onChange={(e) =>
                  onChangeClinicalContext({
                    ...clinicalContext,
                    clinical_history: e.target.value,
                  })
                }
              />
              <input
                aria-label="Examination notes"
                placeholder="Examination notes (e.g., PA view)"
                maxLength={500}
                className={inputClass}
                value={clinicalContext.examination_notes ?? ""}
                onChange={(e) =>
                  onChangeClinicalContext({
                    ...clinicalContext,
                    examination_notes: e.target.value,
                  })
                }
              />
            </div>
          </div>
        )}
      </div>

      <div className="mt-3.5">
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="clinical-query" className="text-xs font-medium text-mute">
            Clinical query
          </label>
          <div className="flex items-center gap-3">
            {queryEdited && (
              <button
                type="button"
                onClick={onResetQuery}
                className="inline-flex items-center gap-1 text-xs text-plum hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                Reset prompt
              </button>
            )}
            <span className="text-[11px] text-mute tabular-nums">{query.length}/4000</span>
          </div>
        </div>
        <textarea
          id="clinical-query"
          rows={2}
          maxLength={4000}
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Ask a clinical or anatomical question about the uploaded image..."
          className="w-full rounded-xl bg-white border border-line px-3 py-2 text-sm leading-relaxed placeholder:text-mute/70 focus:border-plum focus:outline-none focus:ring-2 focus:ring-plum/15 resize-y min-h-[64px] max-h-[130px]"
        />
      </div>

      <div className="flex gap-2 mt-3.5">
        <button
          type="button"
          disabled={!canAnalyze}
          onClick={onAnalyze}
          className="flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-medium bg-plum text-white hover:bg-plum2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Sparkles className="w-4 h-4" />
          <span>
            {isRunning
              ? isComparison
                ? "Comparing…"
                : "Analyzing…"
              : isComparison
                ? "Compare images"
                : "Analyze image"}
          </span>
        </button>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center justify-center h-10 px-4 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
        >
          Clear
        </button>
      </div>

      {isRunning && (
        <div className="h-1 rounded-full bg-lilac overflow-hidden mt-3" aria-hidden="true">
          <div className="h-full w-1/2 bg-plum rounded-full animate-pulse" />
        </div>
      )}
    </section>
  );
}
