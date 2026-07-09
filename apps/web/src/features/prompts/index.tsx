import { useState } from "react";

import { Button, EmptyState, PageHeader } from "../../components/ui";
import { FeedbackPanel } from "../feedback/FeedbackPanel";
import type { PromptTextDiff } from "../../types";
import { promptExportLabel, type PromptExportFormat } from "./exportPrompt";
import { buildPromptComparisonViewModel, buildPromptHistoryItems } from "./mappers";
import type { PromptHistoryPanelProps, PromptComparisonViewModel } from "./types";

export function PromptHistoryPanel(props: PromptHistoryPanelProps) {
  const [exportStatus, setExportStatus] = useState("等待导出");
  const historyItems = buildPromptHistoryItems({
    promptHistory: props.promptHistory,
    currentPromptId: props.currentPromptId
  });

  async function exportArtifact(format: PromptExportFormat, artifact: PromptHistoryPanelProps["promptHistory"][number]) {
    if (!props.projectId) {
      setExportStatus("请先选择项目");
      return;
    }

    setExportStatus(`正在导出 ${promptExportLabel(format)}...`);
    try {
      const response = await props.onExportPromptArtifact(artifact, format);
      void response;
      setExportStatus(`已导出 ${promptExportLabel(format)}：v${artifact.version}`);
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : "导出失败");
    }
  }

  return (
    <section className="panel">
      <PageHeader title="Prompt 版本" description={`查看版本历史，进行对比、回滚派生和导出。${exportStatus}`} />
      {historyItems.length > 0 ? (
        <div className="history-list">
          {historyItems.map((item) => (
            <div key={item.artifact.id} className={item.isActive ? "history-item active" : "history-item"}>
              <button type="button" className="history-select" onClick={() => props.onSelectPrompt(item.artifact)}>
                <span>{item.versionLabel}</span>
                <strong>{item.title}</strong>
                <small>{item.routeLabel}</small>
              </button>
              <div className="history-actions">
                <Button
                  onClick={() => props.onComparePromptVersion(item.artifact.id)}
                  disabled={props.loading || !props.currentPromptId}
                >
                  对比
                </Button>
                <Button onClick={() => props.onRollbackPromptVersion(item.artifact)} disabled={props.loading}>
                  回滚
                </Button>
                <Button onClick={() => void exportArtifact("json", item.artifact)} disabled={props.loading || !props.projectId}>
                  JSON
                </Button>
                <Button onClick={() => void exportArtifact("markdown", item.artifact)} disabled={props.loading || !props.projectId}>
                  Markdown
                </Button>
                <Button onClick={() => void exportArtifact("provider_pack", item.artifact)} disabled={props.loading || !props.projectId}>
                  模型包
                </Button>
              </div>
              <FeedbackPanel
                compact
                title="版本反馈"
                target={{ promptArtifactId: item.artifact.id }}
                disabled={props.loading}
                onSubmit={props.onSubmitFeedback}
              />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无 Prompt 版本" description="编译或编辑图片 Prompt 后会生成版本历史。" />
      )}
      {props.promptComparison ? (
        <PromptComparisonView
          model={buildPromptComparisonViewModel(props.promptComparison)}
          onAdopt={props.onAdoptPromptComparisonField}
          onOpenImageEditor={props.onOpenImageEditor}
        />
      ) : null}
    </section>
  );
}

function PromptComparisonView(props: {
  model: PromptComparisonViewModel;
  onAdopt: PromptHistoryPanelProps["onAdoptPromptComparisonField"];
  onOpenImageEditor: () => void;
}) {
  return (
    <div className="prompt-comparison">
      <div className="comparison-header">
        <div>
          <h3>{props.model.title}</h3>
          <p>采用差异会先回填图片 Prompt 编辑器，保存为新版本前不会覆盖当前版本。</p>
        </div>
        <div className="comparison-actions">
          <Button onClick={() => props.onAdopt("all")} disabled={!props.model.hasChanges}>
            采用全部差异
          </Button>
          <Button variant="primary" onClick={props.onOpenImageEditor}>
            编辑 Prompt
          </Button>
        </div>
      </div>

      <PromptDiffBlock
        title="Positive Prompt"
        diff={props.model.positivePrompt}
        onAdopt={() => props.onAdopt("positivePrompt")}
      />
      <PromptDiffBlock
        title="Negative Prompt"
        diff={props.model.negativePrompt}
        onAdopt={() => props.onAdopt("negativePrompt")}
      />
      <div className="comparison-block">
        <div className="comparison-title">
          <strong>Parameters</strong>
          <div className="comparison-title-actions">
            <span>{props.model.parameters.statusLabel}</span>
            <Button
              onClick={() => props.onAdopt("parameters")}
              disabled={!props.model.parameters.changed}
            >
              采用目标参数
            </Button>
          </div>
        </div>
        <ComparisonColumnLabels />
        <div className="comparison-grid">
          <pre>{props.model.parameters.base}</pre>
          <pre>{props.model.parameters.target}</pre>
        </div>
      </div>
    </div>
  );
}

function PromptDiffBlock(props: { title: string; diff: PromptTextDiff; onAdopt: () => void }) {
  const { title, diff } = props;

  return (
    <div className="comparison-block">
      <div className="comparison-title">
        <strong>{title}</strong>
        <div className="comparison-title-actions">
          <span>
            {diff.changed ? "有变化" : "无变化"} · {diff.baseLength} / {diff.targetLength}
          </span>
          <Button onClick={props.onAdopt} disabled={!diff.changed}>
            采用目标字段
          </Button>
        </div>
      </div>
      <ComparisonColumnLabels />
      <div className="comparison-grid">
        <textarea readOnly value={diff.base} />
        <textarea readOnly value={diff.target} />
      </div>
      <TermDiff label="新增" terms={diff.addedTerms} />
      <TermDiff label="移除" terms={diff.removedTerms} />
    </div>
  );
}

function ComparisonColumnLabels() {
  return (
    <div className="comparison-column-labels">
      <span>当前编辑基准</span>
      <span>目标历史版本</span>
    </div>
  );
}

function TermDiff(props: { label: string; terms: string[] }) {
  if (props.terms.length === 0) return null;

  return (
    <div className="term-diff">
      <span>{props.label}</span>
      {props.terms.map((term) => (
        <code key={term}>{term}</code>
      ))}
    </div>
  );
}
