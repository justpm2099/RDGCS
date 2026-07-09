import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import type { ActiveModal, ActiveView } from "../../types";
import { navItems } from "../../types";
import { activeViewFromPath, projectIdFromPath, routePathForView } from "../../app/routes";

export function useWorkbenchNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const activeView = useMemo(() => activeViewFromPath(location.pathname), [location.pathname]);
  const routeProjectId = useMemo(() => projectIdFromPath(location.pathname), [location.pathname]);
  const activeNavItem = useMemo(
    () => navItems.find((item) => item.id === activeView) ?? navItems[0]!,
    [activeView]
  );
  const navigateToView = useCallback(
    (view: ActiveView, projectId?: string | null) => {
      navigate(routePathForView(view, projectId ?? routeProjectId), { flushSync: true });
    },
    [navigate, routeProjectId]
  );

  useEffect(() => {
    if (location.pathname !== "/") {
      window.sessionStorage.removeItem("rdgcsWorkbenchSeedRedirect");
      return;
    }

    if (location.pathname === "/") {
      if (window.localStorage.getItem("rdgcsWorkbenchSeed")) {
        window.sessionStorage.setItem("rdgcsWorkbenchSeedRedirect", "pending");
        return;
      }
      if (window.sessionStorage.getItem("rdgcsWorkbenchSeedRedirect") === "pending") return;
      navigate("/dashboard", { replace: true });
    }
  }, [location.pathname, navigate]);

  return {
    activeView,
    routeProjectId,
    navigateToView,
    activeModal,
    setActiveModal,
    activeNavItem
  };
}
