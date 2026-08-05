import type { ActiveView, WorkbenchViewProps } from "../types";
import {
  AgentProtocolHubView,
  AiCenterView,
  ArtistWorkbenchView,
  AssetLibraryView,
  CharacterLibraryView,
  ComicBatchView,
  ContentLibraryView,
  DashboardView,
  DraftBoxView,
  GenerationQueueView,
  ImageWorkspaceView,
  PlaceholderView,
  ProviderLabView,
  ProjectsView,
  PromptVersionView,
  ShortDramaView,
  TemplateLibraryView,
  VideoPromptView
} from "./index";

export function WorkbenchRouter(props: { activeView: ActiveView; viewProps: WorkbenchViewProps }) {
  switch (props.activeView) {
    case "dashboard":
      return <DashboardView {...props.viewProps} />;
    case "projects":
      return <ProjectsView {...props.viewProps} />;
    case "artist":
      return <ArtistWorkbenchView {...props.viewProps} />;
    case "image":
      return <ImageWorkspaceView {...props.viewProps} />;
    case "comic":
      return <ComicBatchView {...props.viewProps} />;
    case "video":
      return <VideoPromptView {...props.viewProps} />;
    case "shortDrama":
      return <ShortDramaView {...props.viewProps} />;
    case "draftbox":
      return <DraftBoxView {...props.viewProps} />;
    case "assets":
      return <AssetLibraryView {...props.viewProps} />;
    case "prompts":
      return <PromptVersionView {...props.viewProps} />;
    case "queue":
      return <GenerationQueueView {...props.viewProps} />;
    case "aiCenter":
      return <AiCenterView {...props.viewProps} />;
    case "agentHub":
      return <AgentProtocolHubView {...props.viewProps} />;
    case "characters":
      return <CharacterLibraryView {...props.viewProps} />;
    case "templates":
      return <TemplateLibraryView {...props.viewProps} />;
    case "content":
      return <ContentLibraryView {...props.viewProps} />;
    case "providerLab":
      return <ProviderLabView {...props.viewProps} />;
    default:
      return <PlaceholderView {...props.viewProps} />;
  }
}
