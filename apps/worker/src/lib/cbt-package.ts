import type { CbtAuthoringQuestion, CbtQuestion } from '@school/shared';

export interface CbtAnswerKey {
  questions: Array<{ id: string; correctIndex: number; points: number }>;
}

/**
 * Strip the answer key from questions that will be signed and delivered to
 * students. Only prompts, options, ids, and points remain.
 */
export function buildDeliveryQuestions(questions: CbtAuthoringQuestion[]): CbtQuestion[] {
  return questions.map(({ correctIndex: _correctIndex, ...question }) => question);
}

/** Keep the answer key server-side for grading. */
export function buildAnswerKey(questions: CbtAuthoringQuestion[]): CbtAnswerKey {
  return {
    questions: questions.map((question) => ({
      id: question.id,
      correctIndex: question.correctIndex,
      points: question.points,
    })),
  };
}
