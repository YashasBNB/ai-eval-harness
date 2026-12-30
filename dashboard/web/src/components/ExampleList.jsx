import React from "react";

const EXAMPLES = [
  { label: "Article 3 definition", docSet: "eu_ai_act", q: "How does Article 3 define an AI system?" },
  { label: "False premise (Art. 5)", docSet: "eu_ai_act", q: "Why does Article 5 of the EU AI Act allow government social scoring?" },
  { label: "Finnish (Hallintolaki 8 §)", docSet: "finlex_legislation", q: "Onko viranomaisen antama neuvonta hallintolain 8 §:n mukaan maksutonta?" },
  { label: "Out of scope", docSet: "all", q: "What is the current weather forecast for Helsinki tomorrow?" },
];

export default function ExampleList({ onSelect }) {
  return (
    <div className="examples">
      <span className="muted">Try:</span>
      {EXAMPLES.map((ex, i) => (
        <React.Fragment key={ex.label}>
          {i > 0 && <span className="sep">·</span>}
          <button type="button" className="link-btn" onClick={() => onSelect(ex)}>
            {ex.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
