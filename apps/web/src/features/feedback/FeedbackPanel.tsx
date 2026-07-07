import { useState } from "react";

import { Button } from "../../components/ui";
import type { CreateFeedbackInput, FeedbackDto, FeedbackRating, FeedbackRegenerateStrategy } from "../../types";

const defaultProblemTags = ["主体偏差", "风格不符", "构图问题", "细节错误", "文字/水印", "连续性问题"];

export function FeedbackPanel(props: {
  title?: string;
  target: Omit<CreateFeedbackInput, "rating" | "problemTags" | "note" | "regenerateStrategy" | "metadata">;
  disabled?: boolean;
  compact?: boolean;
  onSubmit: (input: CreateFeedbackInput) => Promise<FeedbackDto>;
}) {
  const [rating, setRating] = useState<FeedbackRating>("up");
  const [problemTags, setProblemTags] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [regenerateStrategy, setRegenerateStrategy] = useState<FeedbackRegenerateStrategy>("none");
  const [status, setStatus] = useState("等待反馈");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setStatus("正在保存反馈...");
    try {
      await props.onSubmit({
        ...props.target,
        rating,
        problemTags,
        note: note.trim() || undefined,
        regenerateStrategy,
        metadata: {
          source: "workbench_feedback_panel"
        }
      });
      setStatus("反馈已保存");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "反馈保存失败");
    } finally {
      setBusy(false);
    }
  }

  function toggleTag(tag: string) {
    setProblemTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  }

  return (
    <section className={props.compact ? "feedback-panel compact" : "feedback-panel"}>
      <div className="feedback-panel-head">
        <strong>{props.title ?? "反馈"}</strong>
        <span>{status}</span>
      </div>
      <div className="feedback-rating-row">
        <button type="button" className={rating === "up" ? "active" : ""} onClick={() => setRating("up")} disabled={busy || props.disabled}>
          满意
        </button>
        <button type="button" className={rating === "down" ? "active" : ""} onClick={() => setRating("down")} disabled={busy || props.disabled}>
          不满意
        </button>
        <button type="button" className={rating === "neutral" ? "active" : ""} onClick={() => setRating("neutral")} disabled={busy || props.disabled}>
          中性
        </button>
      </div>
      <div className="feedback-tag-row">
        {defaultProblemTags.map((tag) => (
          <button
            key={tag}
            type="button"
            className={problemTags.includes(tag) ? "active" : ""}
            onClick={() => toggleTag(tag)}
            disabled={busy || props.disabled}
          >
            {tag}
          </button>
        ))}
      </div>
      <div className="feedback-field-grid">
        <label>
          再生成策略
          <select
            value={regenerateStrategy}
            onChange={(event) => setRegenerateStrategy(event.target.value as FeedbackRegenerateStrategy)}
            disabled={busy || props.disabled}
          >
            <option value="none">仅记录</option>
            <option value="retry_same_prompt">重试同 Prompt</option>
            <option value="revise_prompt">修改 Prompt</option>
            <option value="new_variation">新变体</option>
            <option value="manual_review">人工复核</option>
          </select>
        </label>
        <label>
          备注
          <textarea value={note} onChange={(event) => setNote(event.target.value)} disabled={busy || props.disabled} />
        </label>
      </div>
      <div className="feedback-actions">
        <Button variant="primary" onClick={() => void submit()} disabled={busy || props.disabled}>
          保存反馈
        </Button>
      </div>
    </section>
  );
}
