import type { ActiveView } from "../types";

const projectViewSegments: Partial<Record<ActiveView, string>> = {
  dashboard: "",
  artist: "artist",
  image: "image",
  comic: "comic",
  video: "video",
  shortDrama: "short-drama",
  draftbox: "drafts",
  assets: "assets",
  prompts: "prompts",
  queue: "queue",
  characters: "characters"
};

const standaloneViewPaths: Partial<Record<ActiveView, string>> = {
  dashboard: "/dashboard",
  artist: "/workspace/artist",
  image: "/workspace/image",
  comic: "/workspace/comic",
  video: "/workspace/video",
  shortDrama: "/workspace/short-drama",
  draftbox: "/workspace/drafts",
  assets: "/workspace/assets",
  prompts: "/workspace/prompts",
  queue: "/queue",
  characters: "/workspace/characters",
  providerLab: "/provider-lab"
};

const segmentViews: Record<string, ActiveView> = {
  artist: "artist",
  image: "image",
  comic: "comic",
  video: "video",
  "short-drama": "shortDrama",
  drafts: "draftbox",
  assets: "assets",
  prompts: "prompts",
  queue: "queue",
  characters: "characters"
};

export function routePathForView(view: ActiveView, projectId?: string | null) {
  if (view === "projects") return "/projects";
  if (view === "content") return "/library/content";
  if (view === "templates") return "/library/templates";
  if (view === "providerLab") return "/provider-lab";
  if (view === "aiCenter") return "/ai-center";
  if (view === "agentHub") return "/agent-hub";

  if (projectId && view in projectViewSegments) {
    const segment = projectViewSegments[view];
    return segment ? `/projects/${projectId}/${segment}` : `/projects/${projectId}`;
  }

  if (view in standaloneViewPaths) {
    return standaloneViewPaths[view] ?? "/dashboard";
  }

  return "/projects";
}

export function activeViewFromPath(pathname: string): ActiveView {
  const segments = splitPath(pathname);
  if (segments.length === 0) return "dashboard";
  if (segments[0] === "dashboard") return "dashboard";
  if (segments[0] === "artist") return "artist";
  if (segments[0] === "workspace") {
    const workspaceSegment = segments[1];
    return workspaceSegment ? segmentViews[workspaceSegment] ?? "dashboard" : "dashboard";
  }
  if (segments[0] === "image") return "image";
  if (segments[0] === "comic") return "comic";
  if (segments[0] === "video") return "video";
  if (segments[0] === "short-drama") return "shortDrama";
  if (segments[0] === "drafts") return "draftbox";
  if (segments[0] === "assets") return "assets";
  if (segments[0] === "prompts") return "prompts";
  if (segments[0] === "queue") return "queue";
  if (segments[0] === "characters") return "characters";
  if (segments[0] === "provider-lab") return "providerLab";
  if (segments[0] === "ai-center") return "aiCenter";
  if (segments[0] === "agent-hub") return "agentHub";
  if (segments[0] === "library" && segments[1] === "content") return "content";
  if (segments[0] === "library" && segments[1] === "templates") return "templates";
  if (segments[0] === "projects") {
    if (!segments[1]) return "projects";
    if (!segments[2]) return "dashboard";
    return segmentViews[segments[2]] ?? "dashboard";
  }
  return "dashboard";
}

export function projectIdFromPath(pathname: string) {
  const segments = splitPath(pathname);
  return segments[0] === "projects" && segments[1] ? decodeURIComponent(segments[1]) : null;
}

function splitPath(pathname: string) {
  return pathname.split("/").filter(Boolean);
}
