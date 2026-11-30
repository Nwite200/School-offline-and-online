import { describe, expect, it } from 'vitest';
import type { CbtAuthoringQuestion } from '@school/shared';
import { buildAnswerKey, buildDeliveryQuestions } from '../lib/cbt-package.js';

describe('CBT package answer-key separation', () => {
  const questions: CbtAuthoringQuestion[] = [
    {
      id: 'q1',
      prompt: 'What is 2 + 2?',
      options: ['4', '3', '5', '6'],
      correctIndex: 0,
      points: 5,
    },
    {
      id: 'q2',
      prompt: 'Capital of Ghana?',
      options: ['Accra', 'Lagos', 'Nairobi', 'Kigali'],
      correctIndex: 0,
      points: 5,
    },
  ];

  it('never includes correctIndex in the student delivery package', () => {
    const delivery = buildDeliveryQuestions(questions);
    expect(delivery).toHaveLength(2);
    for (const question of delivery) {
      expect(question).not.toHaveProperty('correctIndex');
      expect(question.options).toHaveLength(4);
      expect(question.points).toBe(5);
    }
  });

  it('produces a server-side answer key with the correct indexes', () => {
    const key = buildAnswerKey(questions);
    expect(key.questions).toEqual([
      { id: 'q1', correctIndex: 0, points: 5 },
      { id: 'q2', correctIndex: 0, points: 5 },
    ]);
  });
});
