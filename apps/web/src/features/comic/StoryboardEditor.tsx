import { useMemo, useState } from "react";

import { Button, Drawer } from "../../components/ui";
import type { ComicPanelDto, WorkbenchViewProps } from "../../types";

export function StoryboardEditor(input: {
  props: WorkbenchViewProps;
  onOpenCreate: () => void;
  onOpenQueueConfirm: () => void;
}) {
  const { props } = input;
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const selectedPanel = props.comicStoryboard.find((panel) => panel.panelId === selectedPanelId) ?? null;
  const sequenceIssue = useMemo(() => getSequenceIssue(props.comicStoryboard), [props.comicStoryboard]);

  const charName = props.comicCharacterName;
  const charHair = props.comicCharacterHairstyle;
  const charFace = props.comicCharacterFacialFeatures;
  const hasCharacterLock = Boolean(charName || charHair || charFace);

  function syncCharacterTagToAllPanels() {
    const tag = [charName, charHair, charFace].filter(Boolean).join(", ");
    if (!tag) return;
    props.comicStoryboard.forEach((panel) => {
      const currentExtra = panel.extraPrompt ?? "";
      if (!currentExtra.includes(tag)) {
        props.actions.updateComicPanel(panel.panelId, "extraPrompt", currentExtra ? `${currentExtra}, ${tag}` : tag);
      }
    });
  }

  function closeDrawer() {
    setSelectedPanelId(null);
  }

  return (
    <div className="storyboard-list">
      {hasCharacterLock ? (
        <div className="continuity-guardian-banner">
          <div className="continuity-info">
            <strong>🛡️ Continuity Guardian (防漂移检查器)</strong>
            <span>已绑定角色: {charName || "项目角色"} {charHair ? `| 发型: ${charHair}` : ""}</span>
          </div>
          <Button variant="secondary" onClick={syncCharacterTagToAllPanels} disabled={props.loading}>
            一键同步角色外貌到所有分镜 Prompt
          </Button>
        </div>
      ) : null}

      <div className="storyboard-toolbar">
        <div className="storyboard-toolbar-copy">
          <span>{props.comicStoryboard.length} 格分镜</span>
          <small>{sequenceIssue ?? "顺序连续，可确认入队"}</small>
        </div>
        <div className="storyboard-actions">
          <Button onClick={input.onOpenCreate} disabled={props.loading}>
            编辑配置
          </Button>
          <Button onClick={props.actions.addComicPanel} disabled={props.loading}>
            新增分镜
          </Button>
          <Button variant="primary" onClick={input.onOpenQueueConfirm} disabled={props.loading || Boolean(sequenceIssue)}>
            查看摘要并入队
          </Button>
        </div>
      </div>

      <div className="storyboard-card-grid">
        {props.comicStoryboard.map((panel) => (
          <StoryboardPanelCard
            key={panel.panelId}
            panel={panel}
            totalPanels={props.comicStoryboard.length}
            loading={props.loading}
            onOpen={() => setSelectedPanelId(panel.panelId)}
            onMove={(direction) => props.actions.moveComicPanel(panel.panelId, direction)}
            onDuplicate={() => props.actions.duplicateComicPanel(panel.panelId)}
            onDelete={() => props.actions.deleteComicPanel(panel.panelId)}
          />
        ))}
      </div>

      <StoryboardPanelDrawer
        panel={selectedPanel}
        totalPanels={props.comicStoryboard.length}
        loading={props.loading}
        onClose={closeDrawer}
        onUpdate={(field, value) => {
          if (!selectedPanel) return;
          props.actions.updateComicPanel(selectedPanel.panelId, field, value);
        }}
        onMove={(direction) => {
          if (!selectedPanel) return;
          props.actions.moveComicPanel(selectedPanel.panelId, direction);
          setSelectedPanelId(`panel-${selectedPanel.order + direction}`);
        }}
        onDuplicate={() => {
          if (!selectedPanel) return;
          props.actions.duplicateComicPanel(selectedPanel.panelId);
        }}
        onDelete={() => {
          if (!selectedPanel) return;
          props.actions.deleteComicPanel(selectedPanel.panelId);
          closeDrawer();
        }}
      />
    </div>
  );
}

function StoryboardPanelCard(input: {
  panel: ComicPanelDto;
  totalPanels: number;
  loading: boolean;
  onOpen: () => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { panel } = input;
  const chips = [panel.scene, panel.action, panel.camera].filter(Boolean);

  return (
    <article className="storyboard-panel">
      <div className="storyboard-panel-head">
        <div>
          <strong>
            {panel.order}. {panel.title ?? panel.panelId}
          </strong>
          <small>{panel.panelId}</small>
        </div>
        <Button onClick={input.onOpen} disabled={input.loading}>
          详情编辑
        </Button>
      </div>
      <p>{panel.storyBeat}</p>
      <div className="storyboard-chip-row">
        {chips.length > 0 ? chips.map((chip) => <span key={chip}>{chip}</span>) : <span>未补充场景/动作/镜头</span>}
      </div>
      {panel.dialogue ? <blockquote>{panel.dialogue}</blockquote> : null}
      <div className="storyboard-actions">
        <Button onClick={() => input.onMove(-1)} disabled={input.loading || panel.order === 1}>
          上移
        </Button>
        <Button onClick={() => input.onMove(1)} disabled={input.loading || panel.order === input.totalPanels}>
          下移
        </Button>
        <Button onClick={input.onDuplicate} disabled={input.loading}>
          复制
        </Button>
        <Button variant="danger" onClick={input.onDelete} disabled={input.loading || input.totalPanels <= 1}>
          删除
        </Button>
      </div>
    </article>
  );
}

function StoryboardPanelDrawer(input: {
  panel: ComicPanelDto | null;
  totalPanels: number;
  loading: boolean;
  onClose: () => void;
  onUpdate: (field: keyof ComicPanelDto, value: string) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const panel = input.panel;
  const promptPreview = panel ? buildPanelPromptPreview(panel) : "";

  return (
    <Drawer
      open={Boolean(panel)}
      title={panel ? `第 ${panel.order} 格详情` : "分镜详情"}
      description="编辑故事节拍、镜头语言和补充 Prompt，保存会即时回填到待入队 storyboard。"
      onClose={input.onClose}
      footer={
        <>
          <Button onClick={() => input.onMove(-1)} disabled={input.loading || !panel || panel.order === 1}>
            上移
          </Button>
          <Button onClick={() => input.onMove(1)} disabled={input.loading || !panel || panel.order === input.totalPanels}>
            下移
          </Button>
          <Button onClick={input.onDuplicate} disabled={input.loading || !panel}>
            复制本格
          </Button>
          <Button variant="danger" onClick={input.onDelete} disabled={input.loading || !panel || input.totalPanels <= 1}>
            删除本格
          </Button>
          <Button variant="primary" onClick={input.onClose}>
            完成
          </Button>
        </>
      }
    >
      {panel ? (
        <div className="storyboard-drawer">
          <label>
            标题
            <input value={panel.title ?? ""} onChange={(event) => input.onUpdate("title", event.target.value)} />
          </label>
          <label>
            故事节拍
            <textarea value={panel.storyBeat} onChange={(event) => input.onUpdate("storyBeat", event.target.value)} />
          </label>
          <div className="storyboard-field-grid">
            <label>
              场景
              <input value={panel.scene ?? ""} onChange={(event) => input.onUpdate("scene", event.target.value)} />
            </label>
            <label>
              动作
              <input value={panel.action ?? ""} onChange={(event) => input.onUpdate("action", event.target.value)} />
            </label>
            <label>
              镜头
              <input value={panel.camera ?? ""} onChange={(event) => input.onUpdate("camera", event.target.value)} />
            </label>
            <label>
              对白 / 字幕
              <input value={panel.dialogue ?? ""} onChange={(event) => input.onUpdate("dialogue", event.target.value)} />
            </label>
            <label>
              构图
              <input value={panel.composition ?? ""} onChange={(event) => input.onUpdate("composition", event.target.value)} />
            </label>
            <label>
              光线
              <input value={panel.lighting ?? ""} onChange={(event) => input.onUpdate("lighting", event.target.value)} />
            </label>
          </div>
          <label>
            补充 Prompt
            <textarea value={panel.extraPrompt ?? ""} onChange={(event) => input.onUpdate("extraPrompt", event.target.value)} />
          </label>
          <div className="storyboard-prompt-preview">
            <span>逐格 Prompt 预览</span>
            <pre>{promptPreview}</pre>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}

function getSequenceIssue(panels: ComicPanelDto[]) {
  if (panels.length === 0) return "暂无分镜";
  const broken = panels.find((panel, index) => panel.order !== index + 1 || panel.panelId !== `panel-${index + 1}`);
  if (!broken) return null;
  return "顺序已调整，请先保存本轮变更后再入队";
}

function buildPanelPromptPreview(panel: ComicPanelDto) {
  return [
    panel.storyBeat,
    panel.scene ? `Scene: ${panel.scene}` : null,
    panel.action ? `Action: ${panel.action}` : null,
    panel.camera ? `Camera: ${panel.camera}` : null,
    panel.composition ? `Composition: ${panel.composition}` : null,
    panel.lighting ? `Lighting: ${panel.lighting}` : null,
    panel.dialogue ? `Dialogue: ${panel.dialogue}` : null,
    panel.extraPrompt ? `Extra: ${panel.extraPrompt}` : null
  ]
    .filter(Boolean)
    .join("\n");
}
