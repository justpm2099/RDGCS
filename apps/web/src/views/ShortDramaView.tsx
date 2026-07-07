import { useMemo, useState } from "react";
import type { ProductionBible } from "@rdgcs/core";

import { postJson } from "../api/http";
import { Button, EmptyState, PageHeader, StatusBadge, SubTabs } from "../components/ui";
import { downloadPromptArtifactExport, promptExportLabel, type PromptExportFormat } from "../features/prompts/exportPrompt";
import type { PromptArtifactDto, WorkbenchViewProps } from "../types";

type CompileShortDramaResponse = {
  promptArtifact: PromptArtifactDto;
  bible: ProductionBible;
};
type ShortDramaSubTab = "compile" | "bible" | "episodes" | "pack";

const defaultStory =
  "女主在雨夜医院走廊发现一部旧手机，屏幕里出现明天的事故画面。她想阻止真相发生，却发现丈夫和医生都在隐藏同一个秘密。";

export function ShortDramaView(props: WorkbenchViewProps) {
  const latestBibleArtifact = useMemo(
    () =>
      [props.promptArtifact, ...props.promptHistory].find(
        (artifact): artifact is PromptArtifactDto => Boolean(artifact && artifact.promptJson?.type === "production_bible")
      ) ?? null,
    [props.promptArtifact, props.promptHistory]
  );
  const latestBible = useMemo(() => readProductionBible(latestBibleArtifact), [latestBibleArtifact]);
  const [sourceText, setSourceText] = useState(props.rawInput || defaultStory);
  const [title, setTitle] = useState(props.project?.title ?? "短剧生产包");
  const [episodeCount, setEpisodeCount] = useState(3);
  const [episodeDurationSeconds, setEpisodeDurationSeconds] = useState(30);
  const [shotsPerEpisode, setShotsPerEpisode] = useState(5);
  const [aspectRatio, setAspectRatio] = useState("9:16");
  const [targetProvider, setTargetProvider] = useState("generic");
  const [targetModel, setTargetModel] = useState("generic-video");
  const [bible, setBible] = useState<ProductionBible | null>(latestBible);
  const [status, setStatus] = useState(latestBible ? "已读取 Production Bible" : "等待短剧素材");
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ShortDramaSubTab>("compile");

  const activeBible = bible ?? latestBible;
  const totalShots =
    activeBible?.episodes.reduce(
      (sum, episode) => sum + episode.scenes.reduce((sceneSum, scene) => sceneSum + scene.shots.length, 0),
      0
    ) ?? 0;

  async function compileShortDramaBible() {
    if (!props.project || props.project.type !== "short_drama") {
      setStatus("请先创建或打开 short_drama 项目");
      return;
    }

    setBusy(true);
    setStatus("正在拆解短剧 Production Bible...");
    try {
      const response = await postJson<CompileShortDramaResponse>(`/api/projects/${props.project.id}/short-drama/compile`, {
        sourceText,
        title: title.trim() || props.project.title,
        episodeCount,
        episodeDurationSeconds,
        shotsPerEpisode,
        aspectRatio,
        targetProvider: targetProvider.trim() || "generic",
        targetModel: targetModel.trim() || "generic-video"
      });
      props.setPromptArtifact(response.promptArtifact);
      await props.actions.refreshProjectHistory();
      setBible(response.bible);
      setStatus(`已生成 ${response.bible.episodes.length} 集 Production Bible`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "短剧 Production Bible 生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function exportProductionBible(format: PromptExportFormat) {
    if (!props.project || !latestBibleArtifact) {
      setStatus("请先生成或打开一个 Production Bible");
      return;
    }

    setBusy(true);
    setStatus(`正在导出 ${promptExportLabel(format)}...`);
    try {
      await downloadPromptArtifactExport({
        projectId: props.project.id,
        promptArtifactId: latestBibleArtifact.id,
        format
      });
      setStatus(`已导出 ${promptExportLabel(format)}：v${latestBibleArtifact.version}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Production Bible 导出失败");
    } finally {
      setBusy(false);
    }
  }

  if (props.project && props.project.type !== "short_drama") {
    return (
      <div className="view-stack">
        <section className="panel">
          <PageHeader title="短剧拆解" description="小说/故事片段到 Production Bible 的结构化工作台。" />
          <EmptyState title="当前不是短剧项目" description="短剧拆解只对 short_drama 项目启用。可通过 AI 解析创建短剧需求，或打开已有短剧项目。" />
        </section>
      </div>
    );
  }

  return (
    <div className="view-stack short-drama-workspace">
      <section className="panel">
        <PageHeader
          title="短剧拆解"
          description="把故事片段拆成角色、场景、集纲、分场和首集 Video Prompt Pack。"
          actions={
            <>
              <Button onClick={() => void exportProductionBible("markdown")} disabled={busy || !latestBibleArtifact}>
                导出 Markdown
              </Button>
              <Button onClick={() => void exportProductionBible("provider_pack")} disabled={busy || !latestBibleArtifact}>
                导出模型包
              </Button>
              <Button variant="primary" onClick={compileShortDramaBible} disabled={busy || !props.project || !sourceText.trim()}>
                生成 Production Bible
              </Button>
            </>
          }
        />

        <div className="short-drama-summary-grid">
          <ShortDramaMetric label="项目" value={props.project?.title ?? "未选择"} detail={props.project?.type ?? "等待 short_drama 项目"} />
          <ShortDramaMetric label="集数" value={activeBible ? `${activeBible.episodes.length}` : `${episodeCount}`} detail={`${episodeDurationSeconds}s / 集`} />
          <ShortDramaMetric label="角色" value={activeBible ? `${activeBible.characters.length}` : "-"} detail="主角、对手、关系人" />
          <ShortDramaMetric label="场景" value={activeBible ? `${activeBible.scenes.length}` : "-"} detail={`${aspectRatio} 竖屏优先`} />
          <ShortDramaMetric label="镜头" value={activeBible ? `${totalShots}` : `${shotsPerEpisode}/集`} detail={status} />
        </div>

        <SubTabs<ShortDramaSubTab>
          ariaLabel="短剧工作台分区"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            { id: "compile", label: "拆解设置", description: "故事、集数、时长和模型参数" },
            { id: "bible", label: "Production Bible", description: "角色、场景和视觉基调", count: activeBible ? activeBible.characters.length + activeBible.scenes.length : 0 },
            { id: "episodes", label: "集纲分镜", description: "每集 beat、分场和镜头", count: activeBible?.episodes.length ?? 0 },
            { id: "pack", label: "首集视频包", description: "首集 Video Prompt Pack", count: activeBible?.video_prompt_pack.shots.length ?? 0 }
          ]}
        />

        {activeTab === "compile" ? (
          <div className="short-drama-compile-panel subtab-panel-stack">
            <label className="span-2">
              故事片段
              <textarea value={sourceText} onChange={(event) => setSourceText(event.target.value)} />
            </label>
            <label>
              标题
              <input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              集数
              <input type="number" min={1} max={30} value={episodeCount} onChange={(event) => setEpisodeCount(clampNumber(Number(event.target.value), 1, 30))} />
            </label>
            <label>
              每集秒数
              <input
                type="number"
                min={1}
                max={600}
                value={episodeDurationSeconds}
                onChange={(event) => setEpisodeDurationSeconds(clampNumber(Number(event.target.value), 1, 600))}
              />
            </label>
            <label>
              每集镜头
              <input type="number" min={3} max={8} value={shotsPerEpisode} onChange={(event) => setShotsPerEpisode(clampNumber(Number(event.target.value), 3, 8))} />
            </label>
            <label>
              画幅
              <input value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} />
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

      {activeBible ? (
        <>
          {activeTab === "bible" ? (
          <section className="panel">
            <PageHeader title="Production Bible" description={activeBible.logline} />
            <div className="short-drama-bible-grid">
              <section>
                <h3>角色</h3>
                {activeBible.characters.map((character) => (
                  <article className="short-drama-card" key={character.character_id}>
                    <div className="short-drama-card-head">
                      <strong>{character.name}</strong>
                      <StatusBadge status="active" label={character.role} />
                    </div>
                    <p>{character.visual_description}</p>
                    <small>{character.motivation ?? "动机待确认"}</small>
                  </article>
                ))}
              </section>

              <section>
                <h3>场景</h3>
                {activeBible.scenes.map((scene) => (
                  <article className="short-drama-card" key={scene.scene_id}>
                    <strong>{scene.name}</strong>
                    <p>{scene.visual_style}</p>
                    <small>{scene.lighting ?? scene.location}</small>
                  </article>
                ))}
              </section>
            </div>
          </section>
          ) : null}

          {activeTab === "episodes" ? (
          <section className="panel">
            <PageHeader title="集纲与分镜" description="每集包含 story beat、钩子、分场动作、对白和镜头列表。" />
            <div className="short-drama-episode-list">
              {activeBible.episodes.map((episode) => (
                <article className="short-drama-episode" key={episode.episode_id}>
                  <div className="short-drama-card-head">
                    <div>
                      <h3>{episode.title}</h3>
                      <p>{episode.logline}</p>
                    </div>
                    <StatusBadge status="active" label={`${episode.runtime_seconds ?? activeBible.video_prompt_pack.duration_seconds}s`} />
                  </div>
                  <div className="short-drama-beat-grid">
                    <span>{episode.hook}</span>
                    <span>{episode.cliffhanger}</span>
                  </div>
                  {episode.scenes.map((scene) => (
                    <div className="short-drama-scene-block" key={scene.scene_id}>
                      <strong>{scene.location}</strong>
                      <p>{scene.action}</p>
                      <small>{scene.dialogue.join(" / ")}</small>
                      <div className="video-shot-grid">
                        {scene.shots.map((shot) => (
                          <article className="video-shot-card" key={`${episode.episode_id}-${shot.shot_id}`}>
                            <div className="video-shot-card-header">
                              <span>{shot.shot_id}</span>
                              <StatusBadge status="active" label={`${formatNumber(shot.duration_seconds)}s`} />
                            </div>
                            <strong>{shot.story_beat}</strong>
                            <p>{shot.scene}</p>
                            <small>{shot.video_prompt}</small>
                          </article>
                        ))}
                      </div>
                    </div>
                  ))}
                </article>
              ))}
            </div>
          </section>
          ) : null}

          {activeTab === "pack" ? (
          <section className="panel">
            <PageHeader title="首集 Video Prompt Pack" description="可作为视频生成队列的首集镜头生产包。" />
            <div className="short-drama-pack-summary">
              <strong>{activeBible.video_prompt_pack.title}</strong>
              <span>
                {activeBible.video_prompt_pack.shots.length} shots · {activeBible.video_prompt_pack.duration_seconds}s · {activeBible.video_prompt_pack.aspect_ratio ?? "auto"}
              </span>
              <p>{activeBible.video_prompt_pack.continuity_notes.join(" ")}</p>
            </div>
          </section>
          ) : null}
        </>
      ) : activeTab === "compile" ? null : (
        <section className="panel">
          <EmptyState title="暂无 Production Bible" description="输入故事片段后生成结构化生产包，结果会保存到 Prompt 版本历史。" />
        </section>
      )}
    </div>
  );
}

function ShortDramaMetric(props: { label: string; value: string; detail: string }) {
  return (
    <div>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function readProductionBible(artifact: PromptArtifactDto | null): ProductionBible | null {
  if (!artifact || artifact.promptJson?.type !== "production_bible") return null;
  return artifact.promptJson as unknown as ProductionBible;
}

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
