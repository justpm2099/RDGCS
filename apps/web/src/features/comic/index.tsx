import { useEffect, useMemo, useState } from "react";

import { getJson } from "../../api/http";
import { Button, EmptyState, Modal, PageHeader } from "../../components/ui";
import type { CharacterDto, CharacterVersionDto, WorkbenchViewProps } from "../../types";
import { ComicBatchQueueConfirmModal } from "./ComicBatchQueueConfirmModal";
import { buildComicCharacterSummary, buildComicWorkspaceSummary, comicBatchStatusText } from "./mappers";
import { StoryboardEditor } from "./StoryboardEditor";

export { BatchGroupedAssetsPanel } from "./BatchGroupedAssetsPanel";

export function ComicBatchPanel(props: WorkbenchViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [queueConfirmOpen, setQueueConfirmOpen] = useState(false);
  const summary = useMemo(
    () =>
      buildComicWorkspaceSummary({
        promptArtifact: props.promptArtifact,
        comicStoryboard: props.comicStoryboard,
        generationBatches: props.generationBatches,
        generationJobs: props.generationJobs,
        batchAssetGroups: props.batchAssetGroups
      }),
    [
      props.batchAssetGroups,
      props.comicStoryboard,
      props.generationBatches,
      props.generationJobs,
      props.promptArtifact
    ]
  );
  const character = useMemo(
    () =>
      buildComicCharacterSummary({
        name: props.comicCharacterName,
        description: props.comicCharacterDescription,
        ageIdentity: props.comicCharacterAgeIdentity,
        facialFeatures: props.comicCharacterFacialFeatures,
        hairstyle: props.comicCharacterHairstyle,
        wardrobe: props.comicCharacterWardrobe,
        colorPalette: props.comicCharacterColorPalette,
        bodyType: props.comicCharacterBodyType,
        expression: props.comicCharacterExpression,
        consistencyNotes: props.comicCharacterConsistencyNotes,
        forbiddenChanges: props.comicCharacterForbiddenChanges
      }),
    [
      props.comicCharacterAgeIdentity,
      props.comicCharacterBodyType,
      props.comicCharacterColorPalette,
      props.comicCharacterConsistencyNotes,
      props.comicCharacterDescription,
      props.comicCharacterExpression,
      props.comicCharacterFacialFeatures,
      props.comicCharacterForbiddenChanges,
      props.comicCharacterHairstyle,
      props.comicCharacterName,
      props.comicCharacterWardrobe
    ]
  );

  useEffect(() => {
    if (window.sessionStorage.getItem("rdgcsOpenComicBatchModal") !== "true") return;
    window.sessionStorage.removeItem("rdgcsOpenComicBatchModal");
    setCreateOpen(true);
  }, []);

  return (
    <section className="panel comic-workbench-panel">
      <PageHeader
        title="漫画套图"
        description="锁定角色设定，生成可编辑分镜，再按 panel 批量入队。"
        actions={
          props.project ? (
            <>
              <Button onClick={props.actions.refreshProjectHistory} disabled={props.loading || !props.project}>
                刷新 Batch
              </Button>
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                创建漫画 Batch
              </Button>
            </>
          ) : null
        }
      />
      {props.promptArtifact ? (
        <>
          <div className="comic-summary-grid">
            <ComicSummaryTile label="基准 Prompt" value={summary.basePromptLabel} detail={props.promptArtifact.title ?? "当前图片 Prompt"} />
            <ComicSummaryTile label="Storyboard" value={`${summary.storyboardCount} 格`} detail={summary.modeLabel} />
            <ComicSummaryTile label="当前 Batch" value={comicBatchStatusText(summary.latestBatch)} detail={summary.retryLabel} />
            <ComicSummaryTile
              label="套图资产"
              value={`${summary.assetCount} 个`}
              detail={`${summary.completedPanelCount}/${summary.totalPanelCount || 0} 格有资产 · 失败 ${summary.failedPanelCount}`}
            />
          </div>

          <div className="comic-character-card">
            <div>
              <span>角色锁定</span>
              <strong>{character.name}</strong>
              <p>{character.description}</p>
            </div>
            <div className="comic-chip-list">
              {character.traits.length > 0
                ? character.traits.map((trait) => <code key={trait}>{trait}</code>)
                : character.consistencyNotes.map((note) => <code key={note}>{note}</code>)}
              {character.wardrobe.slice(0, 3).map((item) => <code key={item}>{item}</code>)}
              {character.colorPalette.slice(0, 3).map((item) => <code key={item}>{item}</code>)}
            </div>
          </div>

          {props.comicStoryboard.length > 0 ? (
            <StoryboardEditor
              props={props}
              onOpenCreate={() => setCreateOpen(true)}
              onOpenQueueConfirm={() => setQueueConfirmOpen(true)}
            />
          ) : (
            <EmptyState
              title="还没有可编辑分镜"
              description="创建漫画 Batch 后，系统会先生成可编辑 Storyboard；确认后再批量入队。"
              actionLabel="创建漫画 Batch"
              onAction={() => setCreateOpen(true)}
            />
          )}

          {createOpen ? (
            <ComicBatchCreateModal
              props={props}
              onClose={() => setCreateOpen(false)}
              onOpenQueueConfirm={() => {
                setCreateOpen(false);
                setQueueConfirmOpen(true);
              }}
            />
          ) : null}
          <ComicBatchQueueConfirmModal
            props={props}
            open={queueConfirmOpen}
            onClose={() => setQueueConfirmOpen(false)}
          />
        </>
      ) : (
        <EmptyState
          title="需要先编译图片 Prompt"
          description="漫画套图会基于当前图片 Prompt 派生每格 Prompt；也可以先打开创建面板复用角色设定。"
          actionLabel="创建漫画 Batch"
          onAction={() => setCreateOpen(true)}
        />
      )}
      {!props.promptArtifact && createOpen ? (
        <ComicBatchCreateModal
          props={props}
          onClose={() => setCreateOpen(false)}
          onOpenQueueConfirm={() => {
            setCreateOpen(false);
            setQueueConfirmOpen(true);
          }}
        />
      ) : null}
    </section>
  );
}

function ComicSummaryTile(props: { label: string; value: string; detail: string }) {
  return (
    <div className="comic-summary-tile">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function ComicBatchCreateModal(input: { props: WorkbenchViewProps; onClose: () => void; onOpenQueueConfirm: () => void }) {
  const { props } = input;
  const [characters, setCharacters] = useState<CharacterDto[]>([]);
  const [characterStatus, setCharacterStatus] = useState("正在读取角色库...");
  const canPreview = !props.loading && Boolean(props.comicStoryline.trim()) && Boolean(props.comicCharacterDescription.trim());
  const canQueue = !props.loading && props.comicStoryboard.length > 0;

  useEffect(() => {
    if (!props.project?.id) return;
    let cancelled = false;
    getJson<{ items: CharacterDto[] }>(`/api/projects/${props.project.id}/characters`)
      .then((response) => {
        if (cancelled) return;
        setCharacters(response.items.filter((item) => item.status === "active" && item.latestVersion));
        setCharacterStatus(response.items.length > 0 ? "可选择项目角色" : "角色库暂无角色");
      })
      .catch((error) => {
        if (!cancelled) setCharacterStatus(error instanceof Error ? error.message : "角色库读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [props.project?.id]);

  function updateCharacterField(setter: (value: string) => void, value: string) {
    if (props.comicStoryboard.length > 0) {
      const confirmed = window.confirm("修改角色设定会清空当前 Storyboard，并需要重新生成分镜。是否继续？");
      if (!confirmed) return;
      props.actions.clearComicStoryboard();
    }
    props.setComicCharacterId(null);
    props.setComicCharacterVersionId(null);
    setter(value);
  }

  function applyCharacterVersion(version: CharacterVersionDto) {
    if (props.comicStoryboard.length > 0) {
      const confirmed = window.confirm("切换角色会清空当前 Storyboard，并需要重新生成分镜。是否继续？");
      if (!confirmed) return;
      props.actions.clearComicStoryboard();
    }
    props.setComicCharacterId(version.characterId);
    props.setComicCharacterVersionId(version.id);
    props.setComicCharacterName(version.name);
    props.setComicCharacterDescription(version.description);
    props.setComicCharacterAgeIdentity(version.ageIdentity ?? "");
    props.setComicCharacterFacialFeatures(version.facialFeatures.join(", "));
    props.setComicCharacterHairstyle(version.hairstyle ?? "");
    props.setComicCharacterWardrobe(version.wardrobe.join(", "));
    props.setComicCharacterColorPalette(version.colorPalette.join(", "));
    props.setComicCharacterBodyType(version.bodyType ?? "");
    props.setComicCharacterExpression(version.expression ?? "");
    props.setComicCharacterConsistencyNotes(version.consistencyNotes.join(", "));
    props.setComicCharacterForbiddenChanges(version.forbiddenChanges.join(", "));
  }

  return (
    <Modal
      title="创建漫画 Batch"
      description="配置角色锁定和故事线，先生成可编辑分镜，再确认入队。"
      onClose={input.onClose}
      footer={
        <>
          <Button onClick={input.onClose} disabled={props.loading}>
            关闭
          </Button>
          <Button
            onClick={() => {
              void props.actions.previewComicStoryboard().then(input.onClose);
            }}
            disabled={!canPreview}
          >
            生成可编辑分镜
          </Button>
          <Button
            variant="primary"
            onClick={input.onOpenQueueConfirm}
            disabled={!canQueue}
          >
            查看摘要并入队
          </Button>
        </>
      }
    >
      <div className="comic-create-form">
        <div className="comic-config-strip">
          <div>
            <span>生成模式</span>
            <strong>image / draft</strong>
          </div>
          <div>
            <span>质量</span>
            <strong>low</strong>
          </div>
          <div>
            <span>重试</span>
            <strong>2 次</strong>
          </div>
        </div>

        <label>
          复用角色
          <select
            value={props.comicCharacterVersionId ?? ""}
            onChange={(event) => {
              const version = characters
                .map((character) => character.latestVersion)
                .find((item): item is CharacterVersionDto => Boolean(item && item.id === event.target.value));
              if (version) applyCharacterVersion(version);
              if (!event.target.value) {
                props.setComicCharacterId(null);
                props.setComicCharacterVersionId(null);
              }
            }}
          >
            <option value="">{characterStatus}</option>
            {characters.map((character) =>
              character.latestVersion ? (
                <option key={character.latestVersion.id} value={character.latestVersion.id}>
                  {character.name} · v{character.currentVersion}
                </option>
              ) : null
            )}
          </select>
        </label>

        <label>
          角色名称
          <input
            value={props.comicCharacterName}
            onChange={(event) => {
              updateCharacterField(props.setComicCharacterName, event.target.value);
            }}
          />
        </label>
        <label>
          基础描述
          <textarea
            value={props.comicCharacterDescription}
            onChange={(event) => {
              updateCharacterField(props.setComicCharacterDescription, event.target.value);
            }}
          />
        </label>
        <div className="comic-character-structured-grid">
          <label>
            年龄/身份
            <input
              value={props.comicCharacterAgeIdentity}
              onChange={(event) => updateCharacterField(props.setComicCharacterAgeIdentity, event.target.value)}
            />
          </label>
          <label>
            面部特征
            <input
              value={props.comicCharacterFacialFeatures}
              onChange={(event) => updateCharacterField(props.setComicCharacterFacialFeatures, event.target.value)}
            />
          </label>
          <label>
            发型
            <input
              value={props.comicCharacterHairstyle}
              onChange={(event) => updateCharacterField(props.setComicCharacterHairstyle, event.target.value)}
            />
          </label>
          <label>
            服装
            <input
              value={props.comicCharacterWardrobe}
              onChange={(event) => updateCharacterField(props.setComicCharacterWardrobe, event.target.value)}
            />
          </label>
          <label>
            色板
            <input
              value={props.comicCharacterColorPalette}
              onChange={(event) => updateCharacterField(props.setComicCharacterColorPalette, event.target.value)}
            />
          </label>
          <label>
            体型/姿态
            <input
              value={props.comicCharacterBodyType}
              onChange={(event) => updateCharacterField(props.setComicCharacterBodyType, event.target.value)}
            />
          </label>
          <label>
            表情基调
            <input
              value={props.comicCharacterExpression}
              onChange={(event) => updateCharacterField(props.setComicCharacterExpression, event.target.value)}
            />
          </label>
          <label>
            一致性约束
            <input
              value={props.comicCharacterConsistencyNotes}
              onChange={(event) => updateCharacterField(props.setComicCharacterConsistencyNotes, event.target.value)}
            />
          </label>
          <label>
            禁用变化项
            <input
              value={props.comicCharacterForbiddenChanges}
              onChange={(event) => updateCharacterField(props.setComicCharacterForbiddenChanges, event.target.value)}
            />
          </label>
        </div>
        <label>
          故事线 / 分镜依据
          <textarea
            value={props.comicStoryline}
            onChange={(event) => {
              props.setComicStoryline(event.target.value);
              props.actions.clearComicStoryboard();
            }}
          />
        </label>
        <label>
          分镜格数
          <input
            type="number"
            min={1}
            max={80}
            value={props.comicPanelCount}
            onChange={(event) => {
              props.setComicPanelCount(Number(event.target.value));
              props.actions.clearComicStoryboard();
            }}
          />
        </label>
      </div>
    </Modal>
  );
}
