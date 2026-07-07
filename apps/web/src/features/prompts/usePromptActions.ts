import type { Dispatch, SetStateAction } from "react";

import { getJson, postJson } from "../../api/http";
import type { ProjectDto, PromptArtifactDto, PromptComparisonDto, PromptComparisonField } from "../../types";
import { upsertById } from "../../utils";

type SetState<T> = Dispatch<SetStateAction<T>>;

export function usePromptActions(input: {
  project: ProjectDto | null;
  promptArtifact: PromptArtifactDto | null;
  promptEditTitle: string;
  promptEditorPositive: string;
  promptEditorNegative: string;
  promptEditorParametersText: string;
  promptEditSummary: string;
  promptComparison: PromptComparisonDto | null;
  setPromptEditTitle: SetState<string>;
  setPromptEditorPositive: SetState<string>;
  setPromptEditorNegative: SetState<string>;
  setPromptEditorParametersText: SetState<string>;
  setPromptEditSummary: SetState<string>;
  setPromptArtifact: SetState<PromptArtifactDto | null>;
  setPromptHistory: SetState<PromptArtifactDto[]>;
  setPromptComparison: SetState<PromptComparisonDto | null>;
  setLoading: SetState<boolean>;
  setStatus: SetState<string>;
}) {
  async function saveEditedPromptVersion() {
    if (!input.project || !input.promptArtifact) return;
    const parameters = parseParametersText(input.promptEditorParametersText);
    if (!parameters) {
      input.setStatus("Parameters JSON 格式无效，请修正后再保存 Prompt 版本");
      return;
    }

    input.setLoading(true);
    input.setStatus("正在保存 Prompt 编辑版本...");

    try {
      const response = await postJson<{ promptArtifact: PromptArtifactDto }>(
        `/api/projects/${input.project.id}/prompts/edit-image`,
        {
          promptArtifactId: input.promptArtifact.id,
          title: input.promptEditTitle.trim() || "工作台手动编辑 Prompt",
          positivePrompt: input.promptEditorPositive,
          negativePrompt: input.promptEditorNegative,
          parameters,
          editSummary: input.promptEditSummary
        }
      );
      input.setPromptArtifact(response.promptArtifact);
      input.setPromptHistory((current) => upsertById([response.promptArtifact, ...current]));
      input.setPromptComparison(null);
      input.setStatus(`已保存 Prompt v${response.promptArtifact.version}`);
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Prompt 编辑保存失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function comparePromptVersion(targetPromptArtifactId: string) {
    if (!input.project || !input.promptArtifact) return;
    input.setLoading(true);
    input.setStatus("正在对比 Prompt 版本...");

    try {
      const comparison = await getJson<PromptComparisonDto>(
        `/api/projects/${input.project.id}/prompts/compare?basePromptArtifactId=${encodeURIComponent(
          input.promptArtifact.id
        )}&targetPromptArtifactId=${encodeURIComponent(targetPromptArtifactId)}`
      );
      input.setPromptComparison(comparison);
      input.setStatus(`已对比当前 v${comparison.base.version} 与 v${comparison.target.version}`);
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Prompt 版本对比失败");
    } finally {
      input.setLoading(false);
    }
  }

  function adoptPromptComparisonField(field: PromptComparisonField) {
    if (!input.promptComparison) return;

    const adoptedFields: string[] = [];
    const { fields, target } = input.promptComparison;

    if ((field === "positivePrompt" || field === "all") && fields.positivePrompt.changed) {
      input.setPromptEditorPositive(fields.positivePrompt.target);
      adoptedFields.push("Positive");
    }

    if ((field === "negativePrompt" || field === "all") && fields.negativePrompt.changed) {
      input.setPromptEditorNegative(fields.negativePrompt.target);
      adoptedFields.push("Negative");
    }

    if ((field === "parameters" || field === "all") && fields.parameters.changed) {
      input.setPromptEditorParametersText(fields.parameters.target);
      adoptedFields.push("Parameters");
    }

    if (adoptedFields.length === 0) {
      input.setStatus("目标版本没有可采用的字段差异");
      return;
    }

    input.setPromptEditTitle(`采用 v${target.version} 差异的 Prompt`);
    input.setPromptEditSummary(`采用 Prompt v${target.version} 的 ${adoptedFields.join("、")} 字段差异。`);
    input.setStatus(`已采用目标 v${target.version} 的 ${adoptedFields.join("、")}，请在图片 Prompt Drawer 保存为新版本`);
  }

  async function rollbackPromptVersion(target: PromptArtifactDto) {
    if (!input.project) return;
    input.setLoading(true);
    input.setStatus(`正在从 Prompt v${target.version} 回滚派生...`);

    try {
      const response = await postJson<{ promptArtifact: PromptArtifactDto }>(
        `/api/projects/${input.project.id}/prompts/${target.id}/rollback`,
        {
          title: `回滚自 v${target.version}`,
          rollbackSummary: `用户在工作台从 Prompt v${target.version} 回滚派生。`
        }
      );
      input.setPromptArtifact(response.promptArtifact);
      input.setPromptHistory((current) => upsertById([response.promptArtifact, ...current]));
      input.setPromptComparison(null);
      input.setStatus(`已生成回滚版本 v${response.promptArtifact.version}`);
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Prompt 回滚失败");
    } finally {
      input.setLoading(false);
    }
  }

  return {
    saveEditedPromptVersion,
    comparePromptVersion,
    adoptPromptComparisonField,
    rollbackPromptVersion
  };
}

function parseParametersText(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
