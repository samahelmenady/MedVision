import { useCallback, useEffect, useState } from "react";

import { deleteReport as apiDeleteReport, fetchReports } from "../../services/apiClient";
import type { ReportSummary } from "../../types/api";

export function useReportHistory() {
  const [history, setHistory] = useState<ReportSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [retentionNotice, setRetentionNotice] = useState<string>(
    "Local storage only (no authentication)."
  );

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetchReports();
      setHistory(res.items);
      setRetentionNotice(res.retention_notice);
    } catch {
      // Keep quiet if backend is offline; header already indicates API offline
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  const removeHistoryReport = useCallback(async (reportId: string) => {
    await apiDeleteReport(reportId);
    setHistory((prev) => prev.filter((item) => item.report_id !== reportId));
  }, []);

  return {
    history,
    historyLoading,
    retentionNotice,
    refreshHistory,
    removeHistoryReport,
  };
}
