import { PromptEditorPanel } from "../features/image";
import { PromptHistoryPanel } from "../features/prompts";
import { downloadPromptArtifactExport } from "../features/prompts/exportPrompt";
import type { WorkbenchViewProps } from "../types";

export function PromptVersionView(props: WorkbenchViewProps) {
  return (
    <div className="workspace-grid">
      <PromptEditorPanel {...props} />
      <PromptHistoryPanel
        loading={props.loading}
        projectId={props.project?.id ?? null}
        promptHistory={props.promptHistory}
        currentPromptId={props.promptArtifact?.id ?? null}
        promptComparison={props.promptComparison}
        onSelectPrompt={props.setPromptArtifact}
        onExportPromptArtifact={(artifact, format) =>
          props.project
            ? downloadPromptArtifactExport({
                projectId: props.project.id,
                promptArtifactId: artifact.id,
                format
              }).then(() => undefined)
            : Promise.reject(new Error("请先选择项目"))
        }
        onSubmitFeedback={props.actions.submitFeedback}
        onComparePromptVersion={props.actions.comparePromptVersion}
        onRollbackPromptVersion={props.actions.rollbackPromptVersion}
        onAdoptPromptComparisonField={props.actions.adoptPromptComparisonField}
        onOpenImageEditor={() => props.setActiveView("image")}
      />
    </div>
  );
}
