import { useEffect, useMemo, useState } from "react";
import { creativeProfilePresets, type CreativeDetailLevel, type CreativeProfile, type CreativeUsage } from "@rdgcs/core";

import { getJson, patchJson } from "../api/http";
import { Button, EmptyState, Modal, PageHeader, StatusBadge } from "../components/ui";
import {
  creativeDetailLevelLabels,
  creativeProfileSummary,
  profileForUsage,
  readProjectCreativeProfile,
  splitVisualPriorities
} from "../creativeProfile";
import type { ProjectDto, WorkbenchViewProps } from "../types";
import { formatDateTime } from "../utils";

type ProjectTypeFilter = "all" | ProjectDto["type"];

type ProjectFormState = {
  title: string;
  description: string;
  status: string;
  creativeProfile: CreativeProfile;
};

const projectTypeLabels: Record<ProjectDto["type"], string> = {
  image: "图片",
  video: "视频",
  short_drama: "短剧"
};

export function ProjectsView(props: WorkbenchViewProps) {
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [status, setStatus] = useState("正在读取项目库...");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ProjectTypeFilter>("all");
  const [editingProject, setEditingProject] = useState<ProjectDto | null>(null);
  const [form, setForm] = useState<ProjectFormState>({
    title: "",
    description: "",
    status: "active",
    creativeProfile: profileForUsage("illustration")
  });

  useEffect(() => {
    void refreshProjects();
  }, []);

  const filteredProjects = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesType = typeFilter === "all" || project.type === typeFilter;
      const matchesQuery =
        !keyword ||
        project.title.toLowerCase().includes(keyword) ||
        (project.description ?? "").toLowerCase().includes(keyword);
      return matchesType && matchesQuery;
    });
  }, [projects, query, typeFilter]);

  async function refreshProjects() {
    setStatus("正在读取项目库...");
    try {
      const response = await getJson<{ items: ProjectDto[] }>("/api/projects");
      setProjects(response.items);
      setStatus(response.items.length > 0 ? `项目库已加载：${response.items.length} 个项目` : "暂无历史项目");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "项目库读取失败");
    }
  }

  function openEdit(project: ProjectDto) {
    setEditingProject(project);
    setForm({
      title: project.title,
      description: project.description ?? "",
      status: project.status ?? "active",
      creativeProfile: readProjectCreativeProfile(project)
    });
  }

  function selectCreativeUsage(usage: CreativeUsage) {
    setForm((current) => ({
      ...current,
      creativeProfile: profileForUsage(usage)
    }));
  }

  function updateCreativeProfile<Key extends keyof CreativeProfile>(key: Key, value: CreativeProfile[Key]) {
    setForm((current) => ({
      ...current,
      creativeProfile: {
        ...current.creativeProfile,
        [key]: value
      }
    }));
  }

  async function saveProjectEdit() {
    if (!editingProject) return;
    setStatus("正在保存项目...");
    try {
      const updated = await patchJson<ProjectDto>(`/api/projects/${editingProject.id}`, {
        title: form.title.trim(),
        description: form.description.trim() || null,
        status: form.status.trim() || "active",
        metadata: {
          editedFrom: "projects-view",
          creativeProfile: form.creativeProfile
        }
      });
      setProjects((current) => current.map((project) => (project.id === updated.id ? updated : project)));
      setEditingProject(null);
      if (props.project?.id === updated.id) props.actions.syncProject(updated);
      setStatus(`已保存项目：${updated.title}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "项目保存失败");
    }
  }

  async function openProject(projectId: string) {
    setStatus("正在打开项目...");
    await props.actions.openProject(projectId);
    setStatus("项目已打开");
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <PageHeader
          title="项目库"
          description="统一查看、打开和编辑所有创作项目，后续资产、Prompt 和任务都会挂在项目下。"
          actions={
            <>
              <Button onClick={() => void refreshProjects()} disabled={props.loading}>
                刷新
              </Button>
              <Button variant="primary" onClick={() => props.setActiveModal("project")}>
                新建项目
              </Button>
            </>
          }
        />

        <div className="project-library-summary">
          <ProjectMetric label="全部项目" value={String(projects.length)} detail={status} />
          <ProjectMetric label="当前项目" value={props.project?.title ?? "未选择"} detail={props.project?.type ?? "等待打开"} />
          <ProjectMetric
            label="筛选结果"
            value={String(filteredProjects.length)}
            detail={typeFilter === "all" ? "全部类型" : projectTypeLabels[typeFilter]}
          />
        </div>

        <div className="project-filter-row">
          <label>
            搜索项目
            <input value={query} placeholder="按标题或描述搜索" onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label>
            项目类型
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as ProjectTypeFilter)}>
              <option value="all">全部类型</option>
              <option value="image">图片项目</option>
              <option value="video">视频项目</option>
              <option value="short_drama">短剧项目</option>
            </select>
          </label>
        </div>

        {filteredProjects.length > 0 ? (
          <div className="project-list">
            {filteredProjects.map((project) => (
              <article className={project.id === props.project?.id ? "project-list-item active" : "project-list-item"} key={project.id}>
                <div className="project-list-main">
                  <div className="project-list-title">
                    <StatusBadge status={project.status === "archived" ? "archived" : "active"} label={project.status ?? "active"} />
                    <strong>{project.title}</strong>
                  </div>
                  <p>{project.description || "暂无项目描述。"}</p>
                  <div className="project-profile-line">
                    <span>{creativeProfileSummary(readProjectCreativeProfile(project))}</span>
                  </div>
                  <small>
                    {projectTypeLabels[project.type]}项目 · 创建 {formatDateTime(project.createdAt ?? "")} · 更新{" "}
                    {formatDateTime(project.updatedAt ?? "")}
                  </small>
                </div>
                <div className="project-list-actions">
                  <Button onClick={() => void openProject(project.id)} disabled={props.loading}>
                    打开
                  </Button>
                  <Button onClick={() => openEdit(project)} disabled={props.loading}>
                    编辑
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="暂无匹配项目"
            description="调整筛选条件，或通过新建项目 Wizard 创建一个新项目。"
            actionLabel="新建项目"
            onAction={() => props.setActiveModal("project")}
          />
        )}
      </section>

      {editingProject ? (
        <Modal
          title="编辑项目"
          description="修改项目基础信息，不影响已有资产、Prompt、任务和反馈关联。"
          onClose={() => setEditingProject(null)}
          footer={
            <>
              <Button onClick={() => setEditingProject(null)}>取消</Button>
              <Button variant="primary" onClick={() => void saveProjectEdit()} disabled={!form.title.trim()}>
                保存项目
              </Button>
            </>
          }
        >
          <div className="project-edit-form">
            <label>
              项目标题
              <input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
            </label>
            <label>
              项目描述
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />
            </label>
            <label>
              项目状态
              <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                <option value="active">active</option>
                <option value="archived">archived</option>
              </select>
            </label>
            <div className="project-profile-editor">
              <div className="project-profile-editor-head">
                <span>作品定位</span>
                <strong>{creativeProfileSummary(form.creativeProfile)}</strong>
              </div>
              <label>
                定位预设
                <select
                  value={form.creativeProfile.usage}
                  onChange={(event) => selectCreativeUsage(event.target.value as CreativeUsage)}
                >
                  {creativeProfilePresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="project-profile-field-grid">
                <label>
                  目标受众
                  <input
                    value={form.creativeProfile.audience}
                    onChange={(event) => updateCreativeProfile("audience", event.target.value)}
                  />
                </label>
                <label>
                  发布平台
                  <input
                    value={form.creativeProfile.platform}
                    onChange={(event) => updateCreativeProfile("platform", event.target.value)}
                  />
                </label>
                <label>
                  表达语气
                  <input
                    value={form.creativeProfile.tone}
                    onChange={(event) => updateCreativeProfile("tone", event.target.value)}
                  />
                </label>
                <label>
                  细腻等级
                  <select
                    value={form.creativeProfile.detailLevel}
                    onChange={(event) => updateCreativeProfile("detailLevel", event.target.value as CreativeDetailLevel)}
                  >
                    {Object.entries(creativeDetailLevelLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                视觉优先级
                <input
                  value={form.creativeProfile.visualPriorities.join("、")}
                  onChange={(event) => updateCreativeProfile("visualPriorities", splitVisualPriorities(event.target.value))}
                />
              </label>
            </div>
            <p className="status-line">项目类型暂不在此处修改，避免已有资产、Prompt 和任务路由错配。</p>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function ProjectMetric(props: { label: string; value: string; detail: string }) {
  return (
    <div className="project-metric">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}
