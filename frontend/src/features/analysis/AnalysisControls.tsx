import { useState } from "react";

import type { AnalysisType, ClinicalContext, WorkspaceStatus } from "../../types/api";
import { ANALYSIS_MODE_OPTIONS, getModeOption } from "./analysisModes";
import { ClinicalContextForm } from "./ClinicalContextForm";

interface AnalysisControlsProps {
  analysisType: AnalysisType;
  query: string;
  queryEdited: boolean;
  clinicalContext: ClinicalContext;
  hasCurrentImage: boolean;
  hasPriorImage: boolean;
  status: WorkspaceStatus;
  onSelectAnalysisType: (mode: AnalysisType) => void;
  onChangeQuery: (value: string) => void;
  onResetQuery: () => void;
  onChangeClinicalContext: (next: ClinicalContext) => void;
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
  onSelectAnalysisType,
  onChangeQuery,
  onResetQuery,
  onChangeClinicalContext,
  onAnalyze,
  onClear,
}: AnalysisControlsProps) {
  const [contextExpanded, setContextExpanded] = useState(false);

  const activeOption = getModeOption(analysisType);
  const isComparison = analysisType === "comparison";
  const isRunning = status === "running";
  const canAnalyze =
    !isRunning &&
    query.trim().length > 0 &&
    hasCurrentImage &&
    (!isComparison || hasPriorImage);

  return (
    <div className="grid gap-3 border-b border-line bg-white px-6 py-5 shrink-0">
      <fieldset className="border-0">
        <legend className="mb-1.5 block text-[13px] font-semibold text-ink">
          Analysis mode
        </legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Analysis mode">
          {ANALYSIS_MODE_OPTIONS.map((option) => {
            const checked = option.value === analysisType;
            return (
              <label
                key={option.value}
                className="relative m-0 cursor-pointer text-[13px] font-medium"
                title={option.description}
              >
                <input
                  type="radio"
                  name="analysis-mode"
                  value={option.value}
                  checked={checked}
                  onChange={() => onSelectAnalysisType(option.value)}
                  className="peer sr-only"
                />
                <span
                  className={`block rounded-full px-3 py-1.5 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum ${
                    checked
                      ? "bg-plum text-white"
                      : "bg-ivory text-ink hover:bg-lav"
                  }`}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
        {activeOption.helperNote && (
          <p className="mt-2 rounded-lg bg-lav/70 px-3 py-2 text-xs text-plum">
            {activeOption.helperNote}
          </p>
        )}
      </fieldset>

      <ClinicalContextForm
        value={clinicalContext}
        expanded={contextExpanded}
        onToggleExpand={() => setContextExpanded((prev) => !prev)}
        onChange={onChangeClinicalContext}
      />

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="clinical-query"
            className="block text-[13px] font-semibold text-ink"
          >
            Clinical query
          </label>
          {queryEdited && (
            <button
              type="button"
              onClick={onResetQuery}
              className="text-xs font-medium text-plum underline underline-offset-4 hover:text-plum2"
            >
              Reset default prompt
            </button>
          )}
        </div>
        <textarea
          id="clinical-query"
          rows={2}
          value={query}
          onChange={(event) => onChangeQuery(event.target.value)}
          placeholder="What should the analysis focus on?"
          className="w-full resize-y rounded-lg border border-line bg-ivory px-3 py-2 text-sm text-ink placeholder:text-mute/80"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onAnalyze}
          disabled={!canAnalyze}
          className="medvision-btn"
        >
          {isRunning
            ? isComparison
              ? "Comparing images..."
              : "Analyzing image..."
            : isComparison
              ? "Compare images"
              : "Analyze image"}
        </button>
        <button type="button" onClick={onClear} className="medvision-btn-ghost">
          Clear
        </button>
      </div>
    </div>
  );
}
