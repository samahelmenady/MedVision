import { useState } from "react";
import { ChevronDown } from "lucide-react";

import type { ClinicalContext, ClinicalSex } from "../../types/api";

interface ClinicalContextFormProps {
  clinicalContext: ClinicalContext;
  onChange: (next: ClinicalContext) => void;
}

export function ClinicalContextForm({ clinicalContext, onChange }: ClinicalContextFormProps) {
  const [open, setOpen] = useState(false);

  const hasContextValues = Boolean(
    (clinicalContext.age !== null && clinicalContext.age !== undefined) ||
      clinicalContext.sex ||
      clinicalContext.symptoms?.trim() ||
      clinicalContext.clinical_history?.trim() ||
      clinicalContext.examination_notes?.trim()
  );

  const inputClass =
    "h-9 w-full rounded-xl bg-white border border-line px-3 text-xs text-ink placeholder:text-mute/70 focus:border-plum focus:outline-none focus:ring-2 focus:ring-plum/15";

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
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
          className={`w-4 h-4 text-mute transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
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
                onChange({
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
                onChange({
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
              onChange={(e) => onChange({ ...clinicalContext, symptoms: e.target.value })}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              aria-label="Relevant clinical history"
              placeholder="Relevant clinical history"
              maxLength={1000}
              className={inputClass}
              value={clinicalContext.clinical_history ?? ""}
              onChange={(e) => onChange({ ...clinicalContext, clinical_history: e.target.value })}
            />
            <input
              aria-label="Examination notes"
              placeholder="Examination notes (e.g., PA view)"
              maxLength={500}
              className={inputClass}
              value={clinicalContext.examination_notes ?? ""}
              onChange={(e) => onChange({ ...clinicalContext, examination_notes: e.target.value })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
