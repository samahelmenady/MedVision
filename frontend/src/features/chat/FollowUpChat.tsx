import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";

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
  "Which anatomical areas require closer clinical correlation?",
  "Translate these findings into plain patient-friendly terms.",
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || loading) return;
    setDraft("");
    await onSendMessage(trimmed);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-lav/65 px-4 py-3 text-xs text-ink">
        <p className="font-semibold text-plum">
          Scoped to Report {reportId.slice(0, 8)}
        </p>
        <p className="mt-0.5 text-mute">
          {backendUsed === "mock"
            ? "MockBackend active — follow-up answers are static non-diagnostic demonstration placeholders."
            : "Questions are answered using this report's stored context only."}
        </p>
      </div>

      {messages.length === 0 ? (
        <div className="rounded-xl border border-line bg-ivory/70 p-4 text-xs text-mute">
          <p className="font-medium text-ink">
            Ask a follow-up question about this report:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setDraft(suggestion)}
                className="rounded-full border border-line bg-white px-3 py-1 text-left text-xs text-ink transition-colors hover:border-mauve hover:bg-lav"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((turn) => {
            const isUser = turn.role === "user";
            return (
              <div
                key={turn.turn_id}
                className={`rounded-xl px-4 py-3 text-sm ${
                  isUser
                    ? "ml-6 bg-plum text-white"
                    : "mr-6 border border-line bg-ivory text-ink"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px] opacity-75">
                  <span className="font-semibold">
                    {isUser ? "You" : "MedVision Assistant"}
                  </span>
                  {turn.backend_used === "mock" && !isUser && (
                    <span>Mock · Demo only</span>
                  )}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{turn.content}</p>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-statusOff">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <label htmlFor="follow-up-question" className="sr-only">
          Follow-up question
        </label>
        <textarea
          id="follow-up-question"
          aria-label="Follow-up question"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask a follow-up question scoped to this report..."
          className="w-full resize-y rounded-lg border border-line bg-ivory px-3 py-2 text-sm text-ink placeholder:text-mute/80"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !draft.trim()}
            className="medvision-btn"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{loading ? "Sending..." : "Send follow-up question"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
