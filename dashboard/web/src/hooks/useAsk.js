import { useEffect, useState } from "react";
import { askQuestion, fetchDocuments } from "../api.js";

/** Holds the question form's values and the latest answer. */
export function useAsk() {
  const [docs, setDocs] = useState([]);
  const [question, setQuestion] = useState("");
  const [docSet, setDocSet] = useState("all");
  const [version, setVersion] = useState("v2");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchDocuments().then(setDocs).catch(() => {});
  }, []);

  async function submit(nextQuestion = question, nextDocSet = docSet) {
    if (!nextQuestion.trim()) return;
    setLoading(true);
    setError("");
    try {
      setResult(await askQuestion(nextQuestion, nextDocSet, version));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function askExample(example) {
    setQuestion(example.q);
    setDocSet(example.docSet);
    submit(example.q, example.docSet);
  }

  return {
    docs, question, setQuestion, docSet, setDocSet, version, setVersion,
    result, error, loading, submit, askExample,
  };
}
