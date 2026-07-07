import { AppShell, NotificationCenter, SidebarNav, TopToolbar } from "./components/ui";
import { useWorkbenchController } from "./hooks/useWorkbenchController";
import { WorkflowModal } from "./views";
import { WorkbenchRouter } from "./views/WorkbenchRouter";

export function App() {
  const controller = useWorkbenchController();

  return (
    <>
      <AppShell
        sidebar={
          <SidebarNav
            activeView={controller.activeView}
            onChange={controller.viewProps.setActiveView}
            project={controller.project}
            aiConfig={controller.aiConfig}
          />
        }
        toolbar={
          <TopToolbar
            title={controller.activeNavItem.label}
            description={controller.activeNavItem.description}
            project={controller.project}
            status={controller.status}
            loading={controller.loading}
            onOpenProject={() => controller.viewProps.setActiveModal("project")}
            onOpenIntent={() => controller.viewProps.setActiveModal("intent")}
            onRefresh={controller.viewProps.actions.refreshProjectHistory}
            canRefresh={Boolean(controller.project)}
          />
        }
      >
        <WorkbenchRouter activeView={controller.activeView} viewProps={controller.viewProps} />
      </AppShell>
      <WorkflowModal
        activeModal={controller.activeModal}
        rawInput={controller.viewProps.rawInput}
        assistantReply={controller.viewProps.assistantReply}
        loading={controller.loading}
        setRawInput={controller.viewProps.setRawInput}
        onClose={() => controller.viewProps.setActiveModal(null)}
        onAskAssistant={controller.viewProps.actions.askAssistant}
        onStartWorkflow={controller.viewProps.actions.startWorkflow}
      />
      <NotificationCenter
        notifications={controller.viewProps.notifications}
        onDismiss={controller.viewProps.actions.dismissNotification}
      />
    </>
  );
}
