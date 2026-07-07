import { useEffect, useMemo, useState } from "react";
import type { Shot, VideoPromptPack } from "@rdgcs/core";

import { postJson } from "../api/http";
import { Button, Drawer, EmptyState, PageHeader, StatusBadge, SubTabs } from "../components/ui";
import { downloadPromptArtifactExport, promptExportLabel, type PromptExportFormat } from "../features/prompts/exportPrompt";
import type { PromptArtifactDto, WorkbenchViewProps } from "../types";

type CompileVideoResponse = {
  promptArtifact: PromptArtifactDto;
  pack: VideoPromptPack;
};

type EditVideoResponse = CompileVideoResponse;
type QueueVideoResponse = {
  generationJob: WorkbenchViewProps["generationJobs"][number];
  assets: WorkbenchViewProps["assetGallery"];
  pollingUrl: string;
  estimatedReadyAt: string | null;
};
type VideoSubTab = "compile" | "shots" | "results";

export function VideoPromptView(props: WorkbenchViewProps) {
  const latestVideoArtifact = useMemo(
    () =>
      [props.promptArtifact, ...props.promptHistory].find(
        (artifact): artifact is PromptArtifactDto => Boolean(artifact && artifact.promptJson?.type === "video_prompt_pack")
      ) ?? null,
    [props.promptArtifact, props.promptHistory]
  );
  const latestPack = useMemo(() => readVideoPromptPack(latestVideoArtifact), [latestVideoArtifact]);
  const [title, setTitle] = useState("视频 Prompt Pack");
  const [shotCount, setShotCount] = useState(4);
  const [durationSeconds, setDurationSeconds] = useState(18);
  const [targetProvider, setTargetProvider] = useState("generic");
  const [targetModel, setTargetModel] = useState("generic-video");
  const [draftPack, setDraftPack] = useState<VideoPromptPack | null>(latestPack);
  const [editorOpen, setEditorOpen] = useState(false);
  const [status, setStatus] = useState("等待视频 Prompt Pack");
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<VideoSubTab>("shots");

  useEffect(() => {
    if (!latestPack) return;
    setDraftPack(clonePack(latestPack));
    setTitle(latestPack.title);
    setShotCount(latestPack.shots.length);
    setDurationSeconds(latestPack.duration_seconds);
    setTargetProvider(latestVideoArtifact?.targetProvider ?? "generic");
    setTargetModel(latestVideoArtifact?.targetModel ?? "generic-video");
    setStatus(`已读取 ${latestPack.shots.length} 个镜头的视频 Prompt Pack`);
  }, [latestPack, latestVideoArtifact?.targetModel, latestVideoArtifact?.targetProvider]);

  const activePack = draftPack ?? latestPack;
  const totalDuration = activePack?.shots.reduce((sum, shot) => sum + shot.duration_seconds, 0) ?? 0;
  const canCompile = Boolean(props.project?.type === "video" && props.tagSet);
  const canSave = Boolean(props.project?.type === "video" && latestVideoArtifact && draftPack?.shots.length);
  const videoJobs = props.generationJobs.filter((job) => job.modality === "video");
  const videoAssets = props.assetGallery.filter((asset) => asset.type === "video");

  async function compileVideoPromptPack() {
    if (!props.project || props.project.type !== "video" || !props.tagSet) {
      setStatus("请先创建视频项目并准备标签版本");
      return;
    }

    setBusy(true);
    setStatus("正在编译视频 Prompt Pack...");
    try {
      const response = await postJson<CompileVideoResponse>(`/api/projects/${props.project.id}/prompts/compile-video`, {
        tagSetId: props.tagSet.id,
        title: title.trim() || "视频 Prompt Pack",
        targetProvider: targetProvider.trim() || "generic",
        targetModel: targetModel.trim() || "generic-video",
        shotCount,
        durationSeconds
      });
      props.setPromptArtifact(response.promptArtifact);
      await props.actions.refreshProjectHistory();
      setDraftPack(clonePack(response.pack));
      setEditorOpen(true);
      setStatus(`已编译 ${response.pack.shots.length} 个镜头，可继续编辑`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "视频 Prompt Pack 编译失败");
    } finally {
      setBusy(false);
    }
  }

  async function saveVideoPromptPack() {
    if (!props.project || !latestVideoArtifact || !draftPack) return;

    const normalizedPack = normalizePack({ ...draftPack, title: title.trim() || draftPack.title });
    setBusy(true);
    setStatus("正在保存视频 Prompt Pack 新版本...");
    try {
      const response = await postJson<EditVideoResponse>(`/api/projects/${props.project.id}/prompts/edit-video-pack`, {
        promptArtifactId: latestVideoArtifact.id,
        title: normalizedPack.title,
        pack: normalizedPack,
        editSummary: "用户在视频镜头列表 UI 中编辑镜头字段后保存。"
      });
      props.setPromptArtifact(response.promptArtifact);
      await props.actions.refreshProjectHistory();
      setDraftPack(clonePack(response.pack));
      setEditorOpen(false);
      setStatus(`已保存视频 Prompt Pack v${response.promptArtifact.version}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "视频 Prompt Pack 保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function queueVideoGeneration() {
    if (!props.project || !latestVideoArtifact) {
      setStatus("请先编译或打开一个视频 Prompt Pack");
      return;
    }

    setBusy(true);
    setStatus("正在加入视频生成队列...");
    try {
      const response = await postJson<QueueVideoResponse>(`/api/projects/${props.project.id}/videos/generate`, {
        promptArtifactId: latestVideoArtifact.id,
        route: "video",
        mode: "standard",
        aspectRatio: activePack?.aspect_ratio,
        format: "mp4",
        priority: 20,
        maxAttempts: 2
      });
      await props.actions.refreshProjectHistory();
      setStatus(`视频任务已入队：${response.generationJob.id.slice(0, 8)}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "视频生成入队失败");
    } finally {
      setBusy(false);
    }
  }

  async function exportVideoPromptPack(format: PromptExportFormat) {
    if (!props.project || !latestVideoArtifact) {
      setStatus("请先编译或打开一个视频 Prompt Pack");
      return;
    }

    setBusy(true);
    setStatus(`正在导出 ${promptExportLabel(format)}...`);
    try {
      await downloadPromptArtifactExport({
        projectId: props.project.id,
        promptArtifactId: latestVideoArtifact.id,
        format
      });
      setStatus(`已导出 ${promptExportLabel(format)}：v${latestVideoArtifact.version}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "视频 Prompt Pack 导出失败");
    } finally {
      setBusy(false);
    }
  }

  function updatePack(update: (pack: VideoPromptPack) => VideoPromptPack) {
    setDraftPack((current) => {
      const source = current ?? latestPack;
      return source ? update(clonePack(source)) : current;
    });
  }

  function updateShot(shotId: string, update: (shot: Shot) => Shot) {
    updatePack((pack) => ({
      ...pack,
      shots: pack.shots.map((shot) => (shot.shot_id === shotId ? update({ ...shot }) : shot))
    }));
  }

  if (props.project && props.project.type !== "video") {
    return (
      <div className="view-stack">
        <section className="panel">
          <PageHeader title="视频镜头列表" description="Video Prompt Pack 的镜头级编辑页。" />
          <EmptyState title="当前不是视频项目" description="视频镜头编辑只对 video 项目启用。可通过 AI 解析创建视频需求，或打开已有视频项目。" />
        </section>
      </div>
    );
  }

  return (
    <div className="view-stack video-workspace">
      <section className="panel">
        <PageHeader
          title="视频镜头列表"
          description="把视频标签编译为可编辑 Shot list，并保存为新的 Video Prompt Pack 版本。"
          actions={
            <>
              <Button onClick={compileVideoPromptPack} disabled={busy || !canCompile}>
                编译视频 Prompt Pack
              </Button>
              <Button onClick={queueVideoGeneration} disabled={busy || !latestVideoArtifact}>
                加入视频队列
              </Button>
              <Button onClick={() => void exportVideoPromptPack("markdown")} disabled={busy || !latestVideoArtifact}>
                导出 Markdown
              </Button>
              <Button onClick={() => void exportVideoPromptPack("provider_pack")} disabled={busy || !latestVideoArtifact}>
                导出模型包
              </Button>
              <Button onClick={props.actions.refreshProjectHistory} disabled={busy || !props.project}>
                刷新结果
              </Button>
              <Button variant="primary" onClick={() => setEditorOpen(true)} disabled={busy || !activePack}>
                编辑镜头列表
              </Button>
            </>
          }
        />

        <div className="video-summary-grid">
          <VideoMetric label="项目" value={props.project?.title ?? "未选择"} detail={props.project?.type ?? "等待 video 项目"} />
          <VideoMetric label="镜头数" value={activePack ? `${activePack.shots.length}` : "-"} detail="支持 3-8 个镜头" />
          <VideoMetric label="总时长" value={activePack ? `${formatNumber(totalDuration)}s` : `${durationSeconds}s`} detail="按镜头时长汇总" />
          <VideoMetric label="视频任务" value={`${videoJobs.length}`} detail={`资产 ${videoAssets.length} 个`} />
          <VideoMetric label="当前版本" value={latestVideoArtifact ? `v${latestVideoArtifact.version}` : "-"} detail={status} />
        </div>

        <SubTabs<VideoSubTab>
          ariaLabel="视频工作台分区"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            { id: "compile", label: "编译设置", description: "标题、镜头数、时长和目标模型" },
            { id: "shots", label: "Shot list", description: "镜头预览和编辑入口", count: activePack?.shots.length ?? 0 },
            { id: "results", label: "生成结果", description: "视频任务和资产", count: videoJobs.length + videoAssets.length }
          ]}
        />

        {activeTab === "compile" ? (
          <div className="video-compile-panel subtab-panel-stack">
            <label>
              标题
              <input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              镜头数
              <input
                type="number"
                min={3}
                max={8}
                value={shotCount}
                onChange={(event) => setShotCount(clampNumber(Number(event.target.value), 3, 8))}
              />
            </label>
            <label>
              总时长秒
              <input
                type="number"
                min={1}
                max={600}
                value={durationSeconds}
                onChange={(event) => setDurationSeconds(clampNumber(Number(event.target.value), 1, 600))}
              />
            </label>
            <label>
              Provider
              <input value={targetProvider} onChange={(event) => setTargetProvider(event.target.value)} />
            </label>
            <label>
              Model
              <input value={targetModel} onChange={(event) => setTargetModel(event.target.value)} />
            </label>
          </div>
        ) : null}
      </section>

      {activeTab === "shots" ? (
      <section className="panel">
        <PageHeader title="Shot list" description="每个镜头都可独立编辑首尾帧、微动作、运镜、时长和最终 prompt。" />
        {activePack ? (
          <div className="video-shot-grid">
            {activePack.shots.map((shot) => (
              <VideoShotCard key={shot.shot_id} shot={shot} />
            ))}
          </div>
        ) : (
          <EmptyState title="暂无视频 Prompt Pack" description="创建或打开视频项目后，先准备标签，再编译为镜头列表。" />
        )}
      </section>
      ) : null}

      {activeTab === "results" ? (
      <section className="panel">
        <PageHeader title="视频生成队列" description="当前项目的视频任务和已入库视频资产。" />
        {videoJobs.length > 0 || videoAssets.length > 0 ? (
          <div className="video-result-grid">
            <div className="video-result-list">
              <h3>Jobs</h3>
              {videoJobs.slice(0, 6).map((job) => (
                <div className={`video-job-row ${job.status}`} key={job.id}>
                  <strong>{job.providerKey} / {job.modelKey}</strong>
                  <span>
                    {job.status} · {job.progress}% · {job.resultAssetCount} assets
                  </span>
                  <small>{job.errorMessage ?? job.id}</small>
                </div>
              ))}
            </div>
            <div className="video-result-list">
              <h3>Assets</h3>
              {videoAssets.slice(0, 6).map((asset) => (
                <a className="video-asset-link" href={asset.uri} target="_blank" rel="noreferrer" key={asset.id}>
                  <strong>{asset.title ?? "Video Asset"}</strong>
                  <span>{asset.mimeType ?? asset.type}</span>
                  <small>{asset.id}</small>
                </a>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState title="暂无视频任务" description="点击“加入视频队列”后，任务会进入通用队列并在完成后产生视频资产。" />
        )}
      </section>
      ) : null}

      <VideoShotEditorDrawer
        open={editorOpen}
        pack={activePack}
        busy={busy}
        title={title}
        setTitle={setTitle}
        onClose={() => setEditorOpen(false)}
        onSave={saveVideoPromptPack}
        canSave={canSave}
        updatePack={updatePack}
        updateShot={updateShot}
      />
    </div>
  );
}

function VideoMetric(props: { label: string; value: string; detail: string }) {
  return (
    <div>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function VideoShotCard(props: { shot: Shot }) {
  return (
    <article className="video-shot-card">
      <div className="video-shot-card-header">
        <span>{props.shot.shot_id}</span>
        <StatusBadge status="active" label={`${formatNumber(props.shot.duration_seconds)}s`} />
      </div>
      <strong>{props.shot.story_beat ?? props.shot.subject_action}</strong>
      <p>{props.shot.scene ?? "未设置场景"}</p>
      <div className="video-shot-tags">
        {[props.shot.shot_size, props.shot.camera_angle, props.shot.camera_movement, props.shot.lens]
          .filter(Boolean)
          .map((item) => (
            <code key={item}>{item}</code>
          ))}
      </div>
      <small>{props.shot.micro_actions.join(", ") || "暂无微动作"}</small>
    </article>
  );
}

function VideoShotEditorDrawer(props: {
  open: boolean;
  pack: VideoPromptPack | null;
  busy: boolean;
  title: string;
  setTitle: (value: string) => void;
  onClose: () => void;
  onSave: () => Promise<void>;
  canSave: boolean;
  updatePack: (update: (pack: VideoPromptPack) => VideoPromptPack) => void;
  updateShot: (shotId: string, update: (shot: Shot) => Shot) => void;
}) {
  return (
    <Drawer
      open={props.open}
      title="视频镜头列表编辑"
      description={props.pack ? `${props.pack.shots.length} 个镜头 · ${formatNumber(props.pack.duration_seconds)}s` : undefined}
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose} disabled={props.busy}>
            关闭
          </Button>
          <Button variant="primary" onClick={() => void props.onSave()} disabled={props.busy || !props.canSave}>
            保存为新版本
          </Button>
        </>
      }
    >
      {props.pack ? (
        <div className="video-shot-editor">
          <section className="panel-detail-section">
            <h3>Pack</h3>
            <label>
              标题
              <input value={props.title} onChange={(event) => props.setTitle(event.target.value)} />
            </label>
            <label>
              画幅
              <input
                value={props.pack.aspect_ratio ?? ""}
                onChange={(event) => props.updatePack((pack) => ({ ...pack, aspect_ratio: event.target.value }))}
              />
            </label>
            <label>
              Negative Prompt
              <textarea
                value={props.pack.negative_prompt ?? ""}
                onChange={(event) => props.updatePack((pack) => ({ ...pack, negative_prompt: event.target.value }))}
              />
            </label>
          </section>

          {props.pack.shots.map((shot) => (
            <section className="video-shot-edit-card" key={shot.shot_id}>
              <div className="video-shot-edit-heading">
                <strong>
                  第 {shot.order} 镜 · {shot.shot_id}
                </strong>
                <span>{formatNumber(shot.duration_seconds)}s</span>
              </div>
              <div className="video-shot-field-grid">
                <ShotInput label="故事节拍" value={shot.story_beat} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, story_beat: value, subject_action: value }))} />
                <ShotNumberInput
                  label="时长秒"
                  value={shot.duration_seconds}
                  onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, duration_seconds: value }))}
                />
                <ShotInput label="场景" value={shot.scene} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, scene: value }))} />
                <ShotInput label="景别" value={shot.shot_size} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, shot_size: value }))} />
                <ShotInput label="机位" value={shot.camera_angle} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, camera_angle: value }))} />
                <ShotInput label="运镜" value={shot.camera_movement} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, camera_movement: value }))} />
                <ShotInput label="焦段" value={shot.lens} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, lens: value }))} />
                <ShotInput label="转场" value={shot.transition} onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, transition: value }))} />
              </div>
              <ShotTextarea
                label="微动作"
                value={shot.micro_actions.join(", ")}
                onChange={(value) =>
                  props.updateShot(shot.shot_id, (next) => ({
                    ...next,
                    micro_actions: splitList(value)
                  }))
                }
              />
              <ShotTextarea
                label="首帧 Prompt"
                value={shot.first_frame_prompt}
                onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, first_frame_prompt: value }))}
              />
              <ShotTextarea
                label="尾帧 Prompt"
                value={shot.last_frame_prompt}
                onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, last_frame_prompt: value }))}
              />
              <ShotTextarea
                label="Video Prompt"
                value={shot.video_prompt}
                onChange={(value) => props.updateShot(shot.shot_id, (next) => ({ ...next, video_prompt: value }))}
              />
            </section>
          ))}
        </div>
      ) : null}
    </Drawer>
  );
}

function ShotInput(props: { label: string; value?: string; onChange: (value: string) => void }) {
  return (
    <label>
      {props.label}
      <input value={props.value ?? ""} onChange={(event) => props.onChange(event.target.value)} />
    </label>
  );
}

function ShotNumberInput(props: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label>
      {props.label}
      <input
        type="number"
        min={0.1}
        step={0.1}
        value={props.value}
        onChange={(event) => props.onChange(Math.max(0.1, Number(event.target.value) || 0.1))}
      />
    </label>
  );
}

function ShotTextarea(props: { label: string; value?: string; onChange: (value: string) => void }) {
  return (
    <label>
      {props.label}
      <textarea value={props.value ?? ""} onChange={(event) => props.onChange(event.target.value)} />
    </label>
  );
}

function readVideoPromptPack(artifact: PromptArtifactDto | null): VideoPromptPack | null {
  if (artifact?.promptJson?.type !== "video_prompt_pack") return null;
  return artifact.promptJson as unknown as VideoPromptPack;
}

function clonePack(pack: VideoPromptPack) {
  return JSON.parse(JSON.stringify(pack)) as VideoPromptPack;
}

function normalizePack(pack: VideoPromptPack): VideoPromptPack {
  const shots = pack.shots.map((shot, index) => ({
    ...shot,
    order: index + 1,
    shot_id: shot.shot_id || `shot_${String(index + 1).padStart(3, "0")}`,
    subject_action: shot.subject_action || shot.story_beat || "performs the central action",
    micro_actions: shot.micro_actions.filter(Boolean),
    video_prompt: shot.video_prompt || shot.subject_action || shot.story_beat || "video shot"
  }));
  return {
    ...pack,
    duration_seconds: Number(shots.reduce((sum, shot) => sum + shot.duration_seconds, 0).toFixed(2)),
    shots
  };
}

function splitList(value: string) {
  return value
    .split(/[,，\n]/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function clampNumber(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
