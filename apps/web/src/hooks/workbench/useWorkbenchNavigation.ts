import { useMemo, useState } from "react";

import type { ActiveModal, ActiveView } from "../../types";
import { navItems } from "../../types";

export function useWorkbenchNavigation() {
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const activeNavItem = useMemo(
    () => navItems.find((item) => item.id === activeView) ?? navItems[0]!,
    [activeView]
  );

  return {
    activeView,
    setActiveView,
    activeModal,
    setActiveModal,
    activeNavItem
  };
}
