import type { WorkbenchViewProps } from "../types";
import { AssetGalleryPanel } from "../features/assets";
import {
  CreativeDetailMatrixPanel,
  ImageGenerationStatusPanel,
  ImageWorkflowPanel,
  PromptEditorPanel,
  TagConfirmationPanel
} from "../features/image";

export function ImageWorkspaceView(props: WorkbenchViewProps) {
  return (
    <div className="image-workspace">
      <ImageWorkflowPanel {...props} />
      <ImageGenerationStatusPanel {...props} />
      <div className="image-workspace-grid">
        <TagConfirmationPanel {...props} />
        <CreativeDetailMatrixPanel {...props} />
        <PromptEditorPanel {...props} />
        <AssetGalleryPanel {...props} />
      </div>
    </div>
  );
}
