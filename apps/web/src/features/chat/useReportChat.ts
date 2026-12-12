import { useCallback, useRef, useState } from "react";

import { ApiClientError, fetchReportChat, sendReportChat } from "../../services/apiClient";
import type { ChatTurn } from "../../types/api";

export function useReportChat() {
  const [chatMessages, setChatMessages] = useState<ChatTurn[]>([]);
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const activeReportIdRef = useRef<string | null>(null);

  const resetChatState = useCallback(() => {
    activeReportIdRef.current = null;
    setChatMessages([]);
    setChatError(null);
    setChatLoading(false);
  }, []);

  const hydrateChatForReport = useCallback(async (reportId: string): Promise<ChatTurn[]> => {
    activeReportIdRef.current = reportId;
    setChatError(null);
    const res = await fetchReportChat(reportId);
    if (activeReportIdRef.current === reportId) {
      setChatMessages(res.messages);
    }
    return res.messages;
  }, []);

  const bindReportChat = useCallback((reportId: string, messages: ChatTurn[] = []) => {
    activeReportIdRef.current = reportId;
    setChatError(null);
    setChatLoading(false);
    setChatMessages(messages);
  }, []);

  const sendFollowUpMessage = useCallback(async (reportId: string | undefined, message: string) => {
    if (!reportId) return;
    const cleaned = message.trim();
    if (!cleaned) return;

    activeReportIdRef.current = reportId;
    setChatLoading(true);
    setChatError(null);
    try {
      const res = await sendReportChat(reportId, cleaned);
      if (activeReportIdRef.current === reportId) {
        setChatMessages(res.messages);
      }
    } catch (err: unknown) {
      if (activeReportIdRef.current !== reportId) return;
      const msg =
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : err instanceof Error
            ? err.message
            : "Failed to send follow-up question.";
      setChatError(msg);
    } finally {
      if (activeReportIdRef.current === reportId) {
        setChatLoading(false);
      }
    }
  }, []);

  return {
    chatMessages,
    chatLoading,
    chatError,
    resetChatState,
    hydrateChatForReport,
    bindReportChat,
    sendFollowUpMessage,
  };
}
