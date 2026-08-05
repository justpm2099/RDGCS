import { useEffect, useState, type ReactNode } from "react";

import { Button, StatusBadge } from "../../components/ui";
import type { QuestionAnswer, QuestionDefinition, QuestionOption } from "./types";

type CompletionReview = {
  status: "completed" | "running" | "active" | "archived";
  label: string;
  title: string;
  description: string;
  actions: ReactNode;
};

type QuestionSelectionProps = {
  question: QuestionDefinition | null;
  questionNumber: number;
  totalQuestions: number;
  disabled?: boolean;
  answer?: QuestionAnswer | null;
  customText: string;
  customPlaceholder?: string;
  completion?: CompletionReview;
  variant?: "panel" | "inline";
  onCustomTextChange: (value: string) => void;
  onAnswer: (answer: QuestionAnswer) => void;
  onPrevious: () => void;
  onSkip: () => void;
  previousDisabled?: boolean;
  skipDisabled?: boolean;
};

export function QuestionSelection(props: QuestionSelectionProps) {
  const [selectedOptionKeys, setSelectedOptionKeys] = useState<string[]>(props.answer?.selectedOptionKeys ?? []);
  const question = props.question;
  const isCompositeChoice = question?.type === "multiple" || question?.type === "hybrid";
  const canSubmitComposite = Boolean(question && isCompositeChoice && (selectedOptionKeys.length > 0 || props.customText.trim()));

  useEffect(() => {
    setSelectedOptionKeys(props.answer?.selectedOptionKeys ?? []);
  }, [props.answer?.questionKey, props.answer?.selectedOptionKeys]);

  function chooseOption(option: QuestionOption) {
    if (!question || props.disabled) return;

    if (isCompositeChoice) {
      setSelectedOptionKeys((current) =>
        current.includes(option.optionKey)
          ? current.filter((key) => key !== option.optionKey)
          : [...current, option.optionKey]
      );
      return;
    }

    props.onAnswer(buildOptionAnswer(question, [option]));
  }

  function submitCompositeAnswer() {
    if (!question || props.disabled || !canSubmitComposite) return;
    const options = question.options.filter((option) => selectedOptionKeys.includes(option.optionKey));
    props.onAnswer(buildOptionAnswer(question, options, props.customText.trim()));
  }

  function submitCustomText() {
    if (!question || props.disabled) return;
    const text = props.customText.trim();
    if (!text) return;
    props.onAnswer({
      questionKey: question.questionKey,
      selectedOptionKeys: [],
      customText: text,
      resolvedValue: text,
      source: "user",
      answeredAt: new Date().toISOString(),
      version: question.version
    });
  }

  return (
    <section className={`${props.variant === "inline" ? "" : "panel"} question-selection-panel artist-question-panel`}>
      <div className="question-selection-head artist-question-head">
        <span>问题 {Math.min(props.questionNumber, props.totalQuestions)} / {props.totalQuestions}</span>
        <h2>{props.completion ? "确认创作包" : question?.title ?? "问题"}</h2>
        <p>{props.completion ? "选择题已完成，可以生成创作包并执行。" : question?.description ?? ""}</p>
      </div>

      {props.completion ? (
        <div className="question-selection-review artist-review-card">
          <StatusBadge status={props.completion.status} label={props.completion.label} />
          <strong>{props.completion.title}</strong>
          <p>{props.completion.description}</p>
          <div className="artist-action-row">{props.completion.actions}</div>
        </div>
      ) : question ? (
        <>
          {question.options.length > 0 ? (
            <div className="question-selection-options artist-choice-list">
              {question.options.map((option) => {
                const selected = selectedOptionKeys.includes(option.optionKey);
                return (
                  <button
                    className={`question-selection-option artist-choice-option ${option.imageUrl ? "has-image-preset" : ""} ${selected ? "selected" : ""}`}
                    key={option.optionKey}
                    type="button"
                    onClick={() => chooseOption(option)}
                    disabled={props.disabled}
                  >
                    {option.imageUrl ? (
                      <div className="preset-card-image-wrap">
                        <img src={option.imageUrl} alt={option.label} className="preset-card-image" />
                        {selected ? <span className="preset-card-badge">✓ 已选</span> : null}
                      </div>
                    ) : null}
                    <div className="preset-card-content">
                      <strong>{option.label}</strong>
                      {option.subtitle ? <em className="preset-card-subtitle">{option.subtitle}</em> : null}
                      {option.description ? <span>{option.description}</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}

          {question.type === "text" ? (
            <div className="question-selection-custom artist-custom-answer">
              <label>
                <span>自定义回答</span>
                <textarea
                  value={props.customText}
                  onChange={(event) => props.onCustomTextChange(event.target.value)}
                  rows={4}
                  placeholder={props.customPlaceholder ?? question.description}
                  disabled={props.disabled}
                />
              </label>
              <Button variant="primary" onClick={submitCustomText} disabled={props.disabled || !props.customText.trim()}>
                使用自定义并进入下一题
              </Button>
            </div>
          ) : null}

          {question.type === "hybrid" ? (
            <div className="question-selection-custom artist-custom-answer">
              <label>
                <span>自定义补充</span>
                <textarea
                  value={props.customText}
                  onChange={(event) => props.onCustomTextChange(event.target.value)}
                  rows={4}
                  placeholder={props.customPlaceholder ?? question.description}
                  disabled={props.disabled}
                />
              </label>
            </div>
          ) : null}

          {isCompositeChoice ? (
            <Button variant="primary" onClick={submitCompositeAnswer} disabled={props.disabled || !canSubmitComposite}>
              确认回答并进入下一题
            </Button>
          ) : null}
        </>
      ) : null}

      <div className="question-selection-nav artist-wizard-nav">
        <Button onClick={props.onPrevious} disabled={props.disabled || props.previousDisabled}>
          上一题
        </Button>
        <Button onClick={props.onSkip} disabled={props.disabled || props.skipDisabled}>
          跳过此题
        </Button>
      </div>
    </section>
  );
}

function buildOptionAnswer(question: QuestionDefinition, options: QuestionOption[], customText = ""): QuestionAnswer {
  const values = options.map((option) => option.value);
  const mapsTo = mergeOptionMaps(options);
  const textParts = [...values, customText].filter(Boolean);
  const resolvedText = textParts.join("；");
  const useStructuredValue = question.type === "hybrid";

  return {
    questionKey: question.questionKey,
    selectedOptionKeys: options.map((option) => option.optionKey),
    selectedOptionValues: values,
    customText: customText || undefined,
    resolvedValue: useStructuredValue
      ? { selectedValues: values, customText: customText || undefined, text: resolvedText, mapsTo }
      : question.type === "multiple" ? values : values[0] ?? "",
    resolvedText,
    mapsTo,
    source: "user",
    answeredAt: new Date().toISOString(),
    version: question.version
  };
}

function mergeOptionMaps(options: QuestionOption[]) {
  const merged: Record<string, unknown> = {};
  for (const option of options) {
    if (!option.mapsTo) continue;
    for (const [key, value] of Object.entries(option.mapsTo)) {
      const current = merged[key];
      if (Array.isArray(current)) {
        merged[key] = Array.isArray(value) ? [...current, ...value] : [...current, value];
      } else if (current !== undefined) {
        merged[key] = Array.isArray(value) ? [current, ...value] : [current, value];
      } else {
        merged[key] = value;
      }
    }
  }
  return Object.keys(merged).length ? merged : undefined;
}
