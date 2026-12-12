import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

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
    <div className="grid gap-2.5 bg-transparent px-4 py-3.5">
      <fieldset className="border-0">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <legend className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-mute">
            Analysis mode
          </legend>
          <span className="text-[11px] font-medium text-plum/80">
            {activeOption.shortLabel}
          </span>
        </div>

        <div
          className="grid grid-cols-2 gap-1.5"
          role="radiogroup"
          aria-label="Analysis mode"
        >
          {ANALYSIS_MODE_OPTIONS.map((option) => {
            const checked = option.value === analysisType;
            return (
              <label
                key={option.value}
                className="relative m-0 cursor-pointer"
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
                  className={`flex w-full items-center justify-center rounded-[9px] border px-2 py-[7px] text-center text-[12px] font-medium leading-tight transition-all duration-200 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum ${
                    checked
                      ? "border-plum bg-plum text-white shadow-sm"
                      : "border-line/90 bg-[#f7f5f3] text-ink hover:border-mauve/70 hover:bg-lav/65"
                  }`}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>

        {activeOption.helperNote && (
          <p className="mt-2 rounded-[9px] border border-rose/70 bg-lav/65 px-2.5 py-1.5 text-[11.5px] text-plum">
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
        <div className="mb-1 flex items-center justify-between gap-2">
          <label
            htmlFor="clinical-query"
            className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-mute"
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
          className="w-full resize-y rounded-[9px] border border-line bg-[#f7f5f3] px-3 py-2 text-[13px] text-ink transition-colors placeholder:text-mute/75 focus:border-mauve focus:bg-white"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onAnalyze}
          disabled={!canAnalyze}
          className="medvision-btn flex-1 sm:flex-initial"
        >
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>
            {isRunning
              ? isComparison
                ? "Comparing images..."
                : "Analyzing image..."
              : isComparison
                ? "Compare images"
                : "Analyze image"}
          </span>
        </button>

        <button
          type="button"
          onClick={onClear}
          className="medvision-btn-ghost"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
