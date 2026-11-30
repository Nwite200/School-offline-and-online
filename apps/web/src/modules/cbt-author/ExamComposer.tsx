import { useState } from 'react';
import type { CbtQuestion, SignedCbtPackage } from '@school/shared';

interface ExamComposerProps {
  token: string;
  onCreated: () => void;
}

interface QuestionDraft {
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
}

function blankQuestion(): QuestionDraft {
  return { prompt: '', options: ['', '', '', ''], correctIndex: 0, points: 5 };
}

export function ExamComposer({ token, onCreated }: ExamComposerProps) {
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [questions, setQuestions] = useState<QuestionDraft[]>([blankQuestion()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SignedCbtPackage | null>(null);

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((current) =>
      current.map((question, i) => (i === index ? { ...question, ...patch } : question)),
    );
  }

  function updateOption(questionIndex: number, optionIndex: number, value: string) {
    setQuestions((current) =>
      current.map((question, i) => {
        if (i !== questionIndex) return question;
        const options = question.options.map((option, oi) => (oi === optionIndex ? value : option));
        return { ...question, options };
      }),
    );
  }

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!title.trim()) {
      setError('Give the exam a title.');
      return;
    }
    const incomplete = questions.some(
      (question) => !question.prompt.trim() || question.options.some((option) => !option.trim()),
    );
    if (incomplete) {
      setError('Every question needs a prompt and four options.');
      return;
    }

    const payload: CbtQuestion[] = questions.map((question, index) => ({
      id: `q${index + 1}`,
      prompt: question.prompt.trim(),
      options: question.options.map((option) => option.trim()),
      correctIndex: question.correctIndex,
      points: Math.max(1, Number(question.points) || 1),
    }));

    setBusy(true);
    const res = await fetch('/api/cbt/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: title.trim(),
        durationMinutes: Math.max(5, Number(durationMinutes) || 45),
        questions: payload,
        publishImmediately,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      signedPackage?: SignedCbtPackage;
      error?: string;
    };
    setBusy(false);
    if (!res.ok || !data.signedPackage) {
      setError(data.error ?? 'Could not create the exam.');
      return;
    }
    setResult(data.signedPackage);
    setTitle('');
    setQuestions([blankQuestion()]);
    onCreated();
  }

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            Create a CBT exam
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            The server signs the package with ECDSA P-256 so students can verify it offline.
          </p>
        </div>
      </div>
      <p className="en-help" style={{ marginTop: 0 }}>
        Select the radio beside the correct option for each question. Correct answers are kept
        server-side and are never included in the downloadable package.
      </p>

      {error && <div className="en-alert en-alert--error">{error}</div>}
      {result && (
        <div className="en-alert">
          Exam created and signed ({result.keyId}).{' '}
          {publishImmediately
            ? 'Students can now sync it to their devices.'
            : 'Publish it when you are ready for students to download it.'}
        </div>
      )}

      <form onSubmit={(e) => void createExam(e)} className="en-form-grid">
        <div className="en-field-row">
          <label className="en-field">
            <span className="en-label">Exam title</span>
            <input
              className="en-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Physics — Mid-term assessment"
            />
          </label>
          <label className="en-field">
            <span className="en-label">Duration (minutes)</span>
            <input
              className="en-input"
              type="number"
              min={5}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="en-exam-questions">
          {questions.map((question, qIndex) => (
            <fieldset key={qIndex} className="en-exam-question">
              <legend>Question {qIndex + 1}</legend>
              <label className="en-field">
                <span className="en-label">Prompt</span>
                <textarea
                  className="en-input"
                  rows={2}
                  value={question.prompt}
                  onChange={(e) => updateQuestion(qIndex, { prompt: e.target.value })}
                  placeholder="Write the question students will answer."
                />
              </label>
              <div className="en-exam-options">
                {question.options.map((option, oIndex) => (
                  <label key={oIndex} className="en-exam-option">
                    <input
                      type="radio"
                      name={`correct-${qIndex}`}
                      checked={question.correctIndex === oIndex}
                      onChange={() => updateQuestion(qIndex, { correctIndex: oIndex })}
                      aria-label={`Mark option ${String.fromCharCode(65 + oIndex)} as correct`}
                    />
                    <span className="en-exam-option-letter">
                      {String.fromCharCode(65 + oIndex)}
                    </span>
                    <input
                      className="en-input"
                      value={option}
                      onChange={(e) => updateOption(qIndex, oIndex, e.target.value)}
                      placeholder={`Option ${String.fromCharCode(65 + oIndex)}`}
                    />
                  </label>
                ))}
              </div>
              <div className="en-exam-question-actions">
                <label className="en-field" style={{ maxWidth: '140px' }}>
                  <span className="en-label">Points</span>
                  <input
                    className="en-input"
                    type="number"
                    min={1}
                    value={question.points}
                    onChange={(e) => updateQuestion(qIndex, { points: Number(e.target.value) })}
                  />
                </label>
                {questions.length > 1 && (
                  <button
                    type="button"
                    className="en-link-btn en-link-btn--danger"
                    onClick={() =>
                      setQuestions((current) => current.filter((_, i) => i !== qIndex))
                    }
                  >
                    Remove question
                  </button>
                )}
              </div>
            </fieldset>
          ))}
        </div>

        <div className="en-exam-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setQuestions((current) => [...current, blankQuestion()])}
          >
            Add question
          </button>
          <label className="en-check">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
            />
            <span>Publish immediately</span>
          </label>
          <button type="submit" className="btn-gold" disabled={busy}>
            {busy ? 'Signing…' : 'Create signed exam'}
          </button>
        </div>
      </form>
    </div>
  );
}
