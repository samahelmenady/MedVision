import { useCallback, useEffect, useState } from "react";

import { Header } from "./components/Header";
import { SettingsModal } from "./components/SettingsModal";
import { Toast } from "./components/Toast";
import { AnalysisControls } from "./features/analysis/AnalysisControls";
import { useAnalysisWorkspace } from "./features/analysis/useAnalysisWorkspace";
import { HistoryDrawer } from "./features/history/HistoryDrawer";
import { LandingView } from "./features/landing/LandingView";
import { ReportPanel } from "./features/report/ReportPanel";
import { ImageViewer } from "./features/viewer/ImageViewer";
import { useHealth } from "./hooks/useHealth";
import type { AnalysisType } from "./types/api";

export default function App() {
  const [inWorkspace, setInWorkspace] = useState(
    () => window.location.hash === "#workspace"
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const healthState = useHealth();
  const workspace = useAnalysisWorkspace();

  const { refresh: refreshHealth } = healthState;
  const { selectAnalysisType } = workspace;

  useEffect(() => {
    const syncFromHash = () => {
      const ws = window.location.hash === "#workspace";
      setInWorkspace(ws);
      if (ws) {
        window.scrollTo(0, 0);
        void refreshHealth();
      }
    };
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [refreshHealth]);

  const launchWorkspace = useCallback(
    (mode?: AnalysisType) => {
      if (mode) selectAnalysisType(mode);
      if (window.location.hash !== "#workspace") {
        window.location.hash = "#workspace";
      }
      setInWorkspace(true);
      window.scrollTo(0, 0);
      void refreshHealth();
    },
    [refreshHealth, selectAnalysisType]
  );

  const goHome = useCallback(() => {
    setHistoryOpen(false);
    setSettingsOpen(false);
    if (window.location.hash !== "#top") {
      window.location.hash = "#top";
    }
    setInWorkspace(false);
    window.scrollTo(0, 0);
  }, []);

  if (!inWorkspace) {
    return <LandingView onLaunchWorkspace={launchWorkspace} />;
  }

  return (
    <div
      id="workspace"
      className="medvision-view-in medvision-workspace-bg flex min-h-screen flex-col text-[14px] text-ink"
    >
      <Header
        health={healthState.health}
        healthLoading={healthState.loading}
        healthError={healthState.error}
        historyCount={workspace.history.length}
        onOpenHistory={() => {
          setHistoryOpen(true);
          void workspace.refreshHistory();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onGoHome={goHome}
      />

      <main className="mx-auto w-full max-w-[1240px] px-5 py-[18px]">
        <div className="grid grid-cols-1 gap-[18px] min-[901px]:h-[calc(100vh-96px)] min-[901px]:min-h-[640px] min-[901px]:max-h-[800px] min-[901px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section
            aria-label="Structured report"
            className="flex min-h-0 flex-col overflow-hidden rounded-[16px] border border-line bg-white/95 shadow-[0_12px_32px_rgba(82,48,72,0.08)] max-[900px]:order-2 max-[900px]:h-[78vh] max-[900px]:min-h-[500px]"
          >
            <ReportPanel
              status={workspace.status}
              statusText={workspace.statusText}
              errorMessage={workspace.errorMessage}
              report={workspace.report}
              exportingFormat={workspace.exportingFormat}
              chatMessages={workspace.chatMessages}
              chatLoading={workspace.chatLoading}
              chatError={workspace.chatError}
              onDismissError={workspace.dismissError}
              onCopyMarkdown={workspace.copyMarkdown}
              onExport={workspace.exportReport}
              onSendChatMessage={workspace.sendFollowUpMessage}
            />
          </section>

          <div className="flex min-h-0 flex-col gap-[14px] max-[900px]:order-1">
            <ImageViewer
              analysisType={workspace.analysisType}
              loadedImage={workspace.loadedImage}
              priorImage={workspace.priorImage}
              onSelectFile={workspace.loadFile}
              onSelectPriorFile={workspace.loadPriorFile}
              onLoadSyntheticSample={workspace.loadSyntheticSample}
              onSwapImages={workspace.swapComparisonImages}
              onRemoveImage={workspace.removeImage}
              onRemovePriorImage={workspace.removePriorImage}
            />

            <section
              aria-label="Analysis controls"
              className="shrink-0 rounded-[16px] border border-white bg-white/85 shadow-[0_12px_32px_rgba(82,48,72,0.08)]"
            >
              <AnalysisControls
                analysisType={workspace.analysisType}
                query={workspace.query}
                queryEdited={workspace.queryEdited}
                clinicalContext={workspace.clinicalContext}
                hasCurrentImage={workspace.loadedImage !== null}
                hasPriorImage={workspace.priorImage !== null}
                status={workspace.status}
                onSelectAnalysisType={workspace.selectAnalysisType}
                onChangeQuery={workspace.updateQuery}
                onResetQuery={workspace.resetQueryToModeDefault}
                onChangeClinicalContext={workspace.setClinicalContext}
                onAnalyze={workspace.runAnalysis}
                onClear={workspace.clearAll}
              />
            </section>
          </div>
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        items={workspace.history}
        loading={workspace.historyLoading}
        retentionNotice={workspace.retentionNotice}
        activeReportId={workspace.report?.report_id ?? null}
        onSelectReport={workspace.loadReportFromHistory}
        onDeleteReport={workspace.deleteSavedReport}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        health={healthState.health}
        healthLoading={healthState.loading}
        healthError={healthState.error}
        retentionNotice={workspace.retentionNotice}
        onRefreshHealth={healthState.refresh}
      />

      <Toast message={workspace.toast} />
    </div>
  );
}
