import type { WorkbenchViewProps } from "../types";
import { BatchGroupedAssetsPanel, ComicBatchPanel } from "../features/comic";
import { BatchListPanel } from "../features/queue";

export function ComicBatchView(props: WorkbenchViewProps) {
  const hasProject = Boolean(props.project);

  return (
    <div className="comic-workspace">
      <ComicBatchPanel {...props} />
      <div className="comic-workspace-grid">
        <BatchGroupedAssetsPanel {...props} />
        <BatchListPanel
          batches={props.generationBatches}
          loading={props.loading}
          hasProject={hasProject}
          onRefresh={props.actions.refreshProjectHistory}
          onCancelBatch={props.actions.cancelGenerationBatch}
          onPauseBatch={props.actions.pauseGenerationBatch}
          onResumeBatch={props.actions.resumeGenerationBatch}
          onRetryFailedJobs={props.actions.retryBatchFailedJobs}
        />
      </div>
    </div>
  );
}
