import { postJson } from "../../api/http";
import type { CreateFeedbackInput, FeedbackDto, ProjectDto, WorkbenchNotification } from "../../types";

type UseFeedbackActionsInput = {
  project: ProjectDto | null;
  setStatus: (value: string) => void;
  pushNotification: (input: Omit<WorkbenchNotification, "id" | "createdAt">) => void;
};

export function useFeedbackActions(props: UseFeedbackActionsInput) {
  async function submitFeedback(input: CreateFeedbackInput) {
    if (!props.project?.id) throw new Error("请先选择项目");
    props.setStatus("正在记录反馈...");
    const response = await postJson<{ feedback: FeedbackDto }>(`/api/projects/${props.project.id}/feedback`, input);
    props.setStatus(`反馈已记录：${feedbackRatingLabel(response.feedback.rating)}`);
    props.pushNotification({
      type: response.feedback.rating === "down" ? "warning" : "success",
      title: "反馈已记录",
      description:
        response.feedback.regenerateStrategy === "none"
          ? "已关联当前产物，后续可用于筛选和复盘。"
          : `已记录再生成策略：${response.feedback.regenerateStrategy}`
    });
    return response.feedback;
  }

  return { submitFeedback };
}

function feedbackRatingLabel(rating: FeedbackDto["rating"]) {
  if (rating === "up") return "满意";
  if (rating === "down") return "不满意";
  return "中性";
}
