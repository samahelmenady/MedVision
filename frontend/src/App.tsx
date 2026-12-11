import { useState } from "react";

import { Header } from "./components/Header";
import { SettingsModal } from "./components/SettingsModal";
import { Toast } from "./components/Toast";
import { AnalysisControls } from "./features/analysis/AnalysisControls";
import { useAnalysisWorkspace } from "./features/analysis/useAnalysisWorkspace";
import { HistoryDrawer } from "./features/history/HistoryDrawer";
import { ReportPanel } from "./features/report/ReportPanel";
import { ImageViewer } from "./features/viewer/ImageViewer";
import { useHealth } from "./hooks/useHealth";

export function App() {
  const { health, loading: healthLoading, error: healthError, refresh: refreshHealth } = useHealth();
  const workspace = useAnalysisWorkspace();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col lg:overflow-hidden bg-cream text-ink">
      <Header
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        historyCount={workspace.history.length}
        onRefreshHealth={refreshHealth}
        onOpenHistory={() => {
          setHistoryOpen(true);
          void workspace.refreshHistory();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex-1 min-h-0 grid lg:grid-cols-[45fr_55fr] gap-5 p-5 lg:px-8">
        <div className="flex flex-col gap-5 min-h-0 order-2 lg:order-1">
          <AnalysisControls
            analysisType={workspace.analysisType}
            query={workspace.query}
            queryEdited={workspace.queryEdited}
            clinicalContext={workspace.clinicalContext}
            hasCurrentImage={workspace.loadedImage !== null}
            hasPriorImage={workspace.priorImage !== null}
            status={workspace.status}
            statusText={workspace.statusText}
            onSelectMode={workspace.selectAnalysisType}
            onChangeQuery={workspace.updateQuery}
            onChangeClinicalContext={workspace.setClinicalContext}
            onResetQuery={workspace.resetQueryToModeDefault}
            onAnalyze={workspace.runAnalysis}
            onClear={workspace.clearAll}
          />

          <ReportPanel
            status={workspace.status}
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
        </div>

        <div className="flex flex-col min-h-0 order-1 lg:order-2">
          <ImageViewer
            analysisType={workspace.analysisType}
            loadedImage={workspace.loadedImage}
            priorImage={workspace.priorImage}
            serverMetadata={workspace.report?.image_metadata ?? null}
            comparisonMetadata={workspace.report?.comparison_metadata ?? null}
            onSelectFile={workspace.loadFile}
            onSelectPriorFile={workspace.loadPriorFile}
            onSelectSample={workspace.loadSyntheticSample}
            onSwapImages={workspace.swapComparisonImages}
            onRemoveImage={workspace.removeImage}
            onRemovePriorImage={workspace.removePriorImage}
          />
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        items={workspace.history}
        loading={workspace.historyLoading}
        retentionNotice={workspace.retentionNotice}
        onClose={() => setHistoryOpen(false)}
        onRefresh={() => void workspace.refreshHistory()}
        onSelect={workspace.loadReportFromHistory}
        onDelete={workspace.deleteSavedReport}
      />

      <SettingsModal
        open={settingsOpen}
        health={health}
        healthError={healthError}
        onRefreshHealth={refreshHealth}
        onClose={() => setSettingsOpen(false)}
      />

      <Toast message={workspace.toast} />
    </div>
  );
}

export default App;
