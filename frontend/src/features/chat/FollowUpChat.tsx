import { useState } from "react";
import { AlertTriangle, Send, ShieldAlert } from "lucide-react";

import type { BackendType, ChatTurn } from "../../types/api";

interface FollowUpChatProps {
  reportId: string;
  backendUsed: BackendType;
  messages: ChatTurn[];
  loading: boolean;
  error: string | null;
  onSendMessage: (message: string) => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  "Summarize the main limitations of this report.",
  "Which image metadata values were processed?",
  "What sections are included in this report?",
];

export function FollowUpChat({
  reportId,
  backendUsed,
  messages,
  loading,
  error,
  onSendMessage,
}: FollowUpChatProps) {
  const [draft, setDraft] = useState("");

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || loading) return;
    setDraft("");
    await onSendMessage(trimmed);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="mb-3 rounded-xl bg-cream border border-line px-3 py-2 text-[11px] text-mute flex items-start gap-2">
        <ShieldAlert className="w-3.5 h-3.5 text-plum shrink-0 mt-0.5" />
        <span>
          Scoped exclusively to report <strong className="text-ink">{reportId.slice(0, 8)}</strong>.{" "}
          {backendUsed === "mock"
            ? "MockBackend active — responses are deterministic non-diagnostic placeholders, not MedGemma output."
            : "Educational follow-up assistant only."}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-xl bg-peach/65 border border-plum/20 px-3 py-2 text-xs text-ink flex items-center gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-plum shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="aethra-scroll flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
        {messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-mute">
              Ask a follow-up question strictly about this report and processed image metadata:
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setDraft(q)}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-xs text-ink hover:bg-lilac transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((turn) => (
            <div
              key={turn.turn_id}
              className={`flex ${turn.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  turn.role === "user"
                    ? "bg-plum text-white"
                    : "bg-cream border border-line text-ink"
                }`}
              >
                {turn.content}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-lilac text-plum px-3.5 py-2 text-xs animate-pulse">
              Generating follow-up response…
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-3 mt-3 border-t border-line">
        <input
          type="text"
          aria-label="Follow-up question"
          maxLength={2000}
          disabled={loading}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder="Ask a follow-up question about this report..."
          className="h-10 flex-1 rounded-xl bg-white border border-line px-3 text-sm placeholder:text-mute/70 focus:border-plum focus:outline-none focus:ring-2 focus:ring-plum/15 disabled:opacity-50"
        />
        <button
          type="button"
          aria-label="Send follow-up question"
          disabled={loading || !draft.trim()}
          onClick={() => void handleSubmit()}
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-plum text-white hover:bg-plum2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
