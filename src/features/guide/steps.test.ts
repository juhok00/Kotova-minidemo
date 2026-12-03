// Tour step helpers (plan 014, AC2).
import { describe, expect, it } from 'vitest';
import { nextStep, stepById, tourSteps, type TourRole } from './steps';

const ROLES: TourRole[] = ['supervisor', 'customer'];

describe('tour steps', () => {
  it('AC2: each role has its own non-empty list of steps with unique ids', () => {
    const supervisor = tourSteps('supervisor');
    const customer = tourSteps('customer');
    expect(supervisor.length).toBeGreaterThan(0);
    expect(customer.length).toBeGreaterThan(0);
    expect(supervisor.map((s) => s.id)).not.toEqual(customer.map((s) => s.id));
    for (const role of ROLES) {
      const ids = tourSteps(role).map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it.each(ROLES)(
    'AC2: nextStep walks the %s tour in order and returns null after the last',
    (role) => {
      const steps = tourSteps(role);
      for (let i = 0; i < steps.length - 1; i++) {
        expect(nextStep(role, steps[i].id)).toEqual(steps[i + 1]);
      }
      expect(nextStep(role, steps[steps.length - 1].id)).toBeNull();
    },
  );

  it('AC2: stepById finds a step of the role and returns null for an unknown id', () => {
    const first = tourSteps('customer')[0];
    expect(stepById('customer', first.id)).toEqual(first);
    expect(stepById('customer', 'no-such-step')).toBeNull();
    expect(nextStep('supervisor', 'no-such-step')).toBeNull();
  });

  it("AC2: another role's step id is unknown to this role", () => {
    const customerOnly = tourSteps('customer').find(
      (step) => !tourSteps('supervisor').some((s) => s.id === step.id),
    );
    expect(customerOnly).toBeDefined();
    expect(stepById('supervisor', customerOnly!.id)).toBeNull();
    expect(nextStep('supervisor', customerOnly!.id)).toBeNull();
  });
});
