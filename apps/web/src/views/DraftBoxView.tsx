import { DraftBoxPanel } from "../features/assets";
import type { WorkbenchViewProps } from "../types";

export function DraftBoxView(props: WorkbenchViewProps) {
  return (
    <main className="view-stack">
      <DraftBoxPanel {...props} />
    </main>
  );
}
