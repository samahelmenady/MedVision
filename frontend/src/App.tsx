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
      className="medvision-view-in flex min-h-screen flex-col bg-ivory text-ink min-[901px]:h-dvh"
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

      <main className="grid flex-1 min-h-0 grid-cols-1 min-[901px]:grid-cols-[minmax(360px,5fr)_7fr]">
        <section
          aria-label="Analysis controls and structured report"
          className="flex min-h-0 flex-col border-line bg-white min-[901px]:border-r"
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
