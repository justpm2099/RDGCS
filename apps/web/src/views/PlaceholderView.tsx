import { EmptyState } from "../components/ui";
import type { WorkbenchViewProps } from "../types";

export function PlaceholderView(props: WorkbenchViewProps) {
  return (
    <div className="view-stack">
      <section className="panel">
        <EmptyState title={props.activeNavItem.label} description="该模块已进入导航结构，业务 UI 会在后续任务中补齐。" />
      </section>
    </div>
  );
}
