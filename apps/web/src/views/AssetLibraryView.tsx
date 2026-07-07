import type { WorkbenchViewProps } from "../types";
import { AssetGalleryPanel } from "../features/assets";

export function AssetLibraryView(props: WorkbenchViewProps) {
  return (
    <div className="view-stack">
      <AssetGalleryPanel {...props} />
    </div>
  );
}
