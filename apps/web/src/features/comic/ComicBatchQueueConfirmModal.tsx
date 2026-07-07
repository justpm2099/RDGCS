import { useMemo } from "react";

import { Button, Modal } from "../../components/ui";
import type { AiCostConfigDto, WorkbenchViewProps } from "../../types";
import { buildComicCharacterSummary } from "./mappers";
import type { ComicCostEstimate } from "./types";

export function ComicBatchQueueConfirmModal(input: {
  props: WorkbenchViewProps;
  open: boolean;
  onClose: () => void;
}) {
  const { props } = input;
  const summary = useMemo(() => buildQueueSummary(props), [props]);
  if (!input.open) return null;

  return (
    <Modal
      title="确认漫画 Batch 入队"
      description="最终入队前集中确认格数、生成路由、质量、成本和失败重试策略。"
      onClose={input.onClose}
      footer={
        <>
          <Button onClick={input.onClose} disabled={props.loading}>
            返回编辑
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              void props.actions.createComicBatch().then(input.onClose);
            }}
            disabled={props.loading || summary.panelCount <= 0 || !props.promptArtifact}
          >
            确认并入队
          </Button>
        </>
      }
    >
      <div className="comic-queue-confirm">
        <div className="comic-queue-metrics">
          <QueueMetric label="分镜格数" value={`${summary.panelCount} 格`} detail={summary.sequenceLabel} />
          <QueueMetric label="生成路由" value={summary.routeLabel} detail={summary.modeLabel} />
          <QueueMetric label="质量 / 尺寸" value={summary.qualityLabel} detail={summary.sizeLabel} />
          <QueueMetric label="预估成本" value={summary.costLabel} detail={summary.costDetail} />
          <QueueMetric label="重试策略" value={summary.retryLabel} detail={summary.priorityLabel} />
          <QueueMetric label="基准 Prompt" value={summary.promptLabel} detail={summary.promptDetail} />
        </div>

        <div className="comic-queue-character">
          <span>角色锁定</span>
          <strong>{summary.characterName}</strong>
          <p>{summary.characterDescription}</p>
        </div>

        <div className="comic-queue-panels">
          <div className="comic-queue-section-title">
            <strong>入队 Panel</strong>
            <span>{summary.panelCount} 个独立生成任务</span>
          </div>
          {props.comicStoryboard.slice(0, 8).map((panel) => (
            <div className="comic-queue-panel-row" key={panel.panelId}>
              <span>第 {panel.order} 格</span>
              <strong>{panel.storyBeat}</strong>
              <small>{[panel.scene, panel.action, panel.camera].filter(Boolean).join(" · ") || "未补充场景/动作/镜头"}</small>
            </div>
          ))}
          {props.comicStoryboard.length > 8 ? <p>还有 {props.comicStoryboard.length - 8} 格将在入队时一并生成。</p> : null}
        </div>
      </div>
    </Modal>
  );
}

function QueueMetric(props: { label: string; value: string; detail: string }) {
  return (
    <div className="comic-queue-metric">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function buildQueueSummary(props: WorkbenchViewProps) {
  const panelCount = props.comicStoryboard.length;
  const quality = String(props.draftImageRoute?.defaultParameters.quality ?? "low");
  const cost = estimateCost(panelCount, quality, props.aiConfig?.runtime.costEstimates);
  const character = buildComicCharacterSummary({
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
  });
  return {
    panelCount,
    sequenceLabel: panelCount > 0 ? "panel-1..n / order 1..n 连续" : "暂无可入队分镜",
    routeLabel: props.draftImageRoute
      ? `${props.draftImageRoute.providerKey} / ${props.draftImageRoute.modelKey}`
      : "image_draft",
    modeLabel: "draft 草图模式",
    qualityLabel: cost.quality,
    sizeLabel: String(props.draftImageRoute?.defaultParameters.size ?? "默认模型尺寸"),
    costLabel: `${cost.total} ${cost.currency}`,
    costDetail: `${cost.perImage} ${cost.currency} / 格，按 ${panelCount} 格估算`,
    retryLabel: "最多 2 次",
    priorityLabel: "优先级 10，失败自动重试",
    promptLabel: props.promptArtifact ? `Prompt v${props.promptArtifact.version}` : "未选择 Prompt",
    promptDetail: props.promptArtifact?.title ?? props.promptArtifact?.id ?? "需要先编译图片 Prompt",
    characterName: character.name,
    characterDescription: [
      character.description,
      character.consistencyNotes.length > 0 ? `一致性：${character.consistencyNotes.join(", ")}` : "",
      character.forbiddenChanges.length > 0 ? `禁用变化：${character.forbiddenChanges.join(", ")}` : ""
    ]
      .filter(Boolean)
      .join("；")
  };
}

function estimateCost(
  panelCount: number,
  quality: string,
  costConfig: AiCostConfigDto | undefined
): ComicCostEstimate {
  const perImage = resolveCostPerImage(quality, costConfig);
  return {
    perImage,
    total: Number((perImage * panelCount).toFixed(6)),
    currency: costConfig?.currency ?? "estimate_units",
    quality
  };
}

function resolveCostPerImage(
  quality: string,
  costConfig: AiCostConfigDto | undefined
) {
  const normalized = quality.toLowerCase();
  if (normalized === "low") return costConfig?.image.low ?? 0.02;
  if (normalized === "medium") return costConfig?.image.medium ?? 0.04;
  if (normalized === "auto") return costConfig?.image.auto ?? costConfig?.image.medium ?? 0.04;
  return costConfig?.image.high ?? 0.08;
}
