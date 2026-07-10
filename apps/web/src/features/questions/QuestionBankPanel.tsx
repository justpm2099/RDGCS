import { PageHeader } from "../../components/ui";
import type { QuestionDefinition } from "./types";

export function QuestionBankPanel(props: { title: string; description?: string; questions: QuestionDefinition[] }) {
  return (
    <section className="panel question-bank-panel">
      <PageHeader title={props.title} description={props.description} />
      <div className="question-bank-list">
        {props.questions.map((question) => (
          <article className="question-bank-card" key={question.questionKey}>
            <div className="question-bank-card-head">
              <div>
                <strong>{question.title}</strong>
                <span>{question.questionKey}</span>
              </div>
              <small>{question.domain} / {question.type} / v{question.version}</small>
            </div>
            {question.description ? <p>{question.description}</p> : null}
            <div className="question-bank-option-list">
              {question.options.map((option) => (
                <div className="question-bank-option" key={option.optionKey}>
                  <strong>{option.label}</strong>
                  <span>{option.value}</span>
                  {option.description ? <small>{option.description}</small> : null}
                  {option.mapsTo ? <code>{JSON.stringify(option.mapsTo)}</code> : null}
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
