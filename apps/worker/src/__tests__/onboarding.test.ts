import { describe, expect, it } from 'vitest';
import { buildDeterministicSetupPlan } from '../routes/onboarding.js';

describe('deterministic onboarding plan', () => {
  it('marks everything incomplete for an empty draft, including human approval', () => {
    const plan = buildDeterministicSetupPlan({});
    expect(plan).toHaveLength(6);
    expect(plan.filter((step) => step.completed)).toHaveLength(0);
    expect(plan[5].key).toBe('human_approval');
    expect(plan[5].completed).toBe(false);
  });

  it('completes content steps but never auto-approves', () => {
    const plan = buildDeterministicSetupPlan({
      schoolName: 'Riverside Academy',
      country: 'Ghana',
      city: 'Accra',
      educationLevels: ['Secondary'],
      sessionName: '2027/2028',
      termName: 'First Term',
      classes: ['Grade 7'],
      subjects: ['Mathematics'],
      primaryColor: '#F5A623',
      aboutContent: 'A school.',
      admissionsSummary: 'Apply online.',
    });

    expect(plan.slice(0, 5).every((step) => step.completed)).toBe(true);
    expect(plan[5].completed).toBe(false);
  });
});
