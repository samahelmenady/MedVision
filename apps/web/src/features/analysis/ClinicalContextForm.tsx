import { ChevronDown, ChevronRight } from "lucide-react";
import type { ClinicalContext, ClinicalSex } from "../../types/api";

interface ClinicalContextFormProps {
  value: ClinicalContext;
  expanded: boolean;
  onToggleExpand: () => void;
  onChange: (next: ClinicalContext) => void;
}

export function ClinicalContextForm({
  value,
  expanded,
  onToggleExpand,
  onChange,
}: ClinicalContextFormProps) {
  const filledCount = [
    value.age != null ? String(value.age) : "",
    value.sex ?? "",
    value.symptoms ?? "",
    value.clinical_history ?? "",
    value.examination_notes ?? "",
  ].filter((item) => item.trim().length > 0).length;

  return (
    <div className="overflow-hidden rounded-[9px] border border-line bg-[#f7f5f3]">
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-[12.5px] font-semibold text-ink transition-colors hover:bg-lav/45 hover:text-plum"
      >
        <span className="flex items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-plum" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-mute" />
          )}
          <span>Clinical context (optional)</span>
        </span>
        <span className="text-xs font-medium text-mute">
          {filledCount > 0 ? `${filledCount} provided` : "Age, sex, symptoms"}
        </span>
      </button>

      {expanded && (
        <div className="grid grid-cols-1 gap-3 border-t border-line bg-white/85 p-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ctx-age"
              className="mb-1 block text-xs font-medium text-mute"
            >
              Age
            </label>
            <input
              id="ctx-age"
              type="number"
              min={0}
              max={130}
              placeholder="e.g. 45"
              value={value.age ?? ""}
              onChange={(event) => {
                const raw = event.target.value.trim();
                onChange({
                  ...value,
                  age: raw === "" ? null : Number(raw),
                });
              }}
              className="w-full rounded-[10px] border border-line bg-ivory/85 px-3 py-1.5 text-sm text-ink focus:border-mauve focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="ctx-sex"
              className="mb-1 block text-xs font-medium text-mute"
            >
              Sex
            </label>
            <select
              id="ctx-sex"
              value={value.sex ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  sex: (event.target.value || null) as ClinicalSex | null,
                })
              }
              className="w-full rounded-[10px] border border-line bg-ivory/85 px-3 py-1.5 text-sm text-ink focus:border-mauve focus:bg-white"
            >
              <option value="">Unspecified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="ctx-symptoms"
              className="mb-1 block text-xs font-medium text-mute"
            >
              Symptoms
            </label>
            <input
              id="ctx-symptoms"
              type="text"
              maxLength={500}
              placeholder="Presenting symptoms or reason for exam"
              value={value.symptoms ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  symptoms: event.target.value || null,
                })
              }
              className="w-full rounded-[10px] border border-line bg-ivory/85 px-3 py-1.5 text-sm text-ink focus:border-mauve focus:bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="ctx-history"
              className="mb-1 block text-xs font-medium text-mute"
            >
              Relevant clinical history
            </label>
            <input
              id="ctx-history"
              type="text"
              maxLength={800}
              placeholder="Prior imaging, surgeries, comorbidities"
              value={value.clinical_history ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  clinical_history: event.target.value || null,
                })
              }
              className="w-full rounded-[10px] border border-line bg-ivory/85 px-3 py-1.5 text-sm text-ink focus:border-mauve focus:bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="ctx-notes"
              className="mb-1 block text-xs font-medium text-mute"
            >
              Examination notes
            </label>
            <input
              id="ctx-notes"
              type="text"
              maxLength={500}
              placeholder="Technique or acquisition notes"
              value={value.examination_notes ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  examination_notes: event.target.value || null,
                })
              }
              className="w-full rounded-[10px] border border-line bg-ivory/85 px-3 py-1.5 text-sm text-ink focus:border-mauve focus:bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
