import AnswerCard from "./AnswerCard.jsx";
import QuestionForm from "./QuestionForm.jsx";
import SourceList from "./SourceList.jsx";

export default function AskTab({ ask }) {
  return (
    <div className="ask-grid">
      <section className="ask-main">
        <p className="notice">
          Answers are AI-generated from public legislative texts for demonstration only and are not legal advice.
        </p>
        <QuestionForm ask={ask} />
        {ask.error && <p className="error">{ask.error}</p>}
        {ask.result && <AnswerCard result={ask.result} />}
      </section>
      <SourceList result={ask.result} />
    </div>
  );
}
