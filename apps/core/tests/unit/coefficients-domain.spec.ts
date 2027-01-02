import { describe, expect, it } from 'vitest';

import {
  CoefficientsDomain,
  type CoefficientComponent,
} from '@/domains/coefficients-domain.js';

const requirements = {
  freeCredits: 4,
  limitedCredits: 4,
  mandatoryCredits: 12,
};

function buildComponent(
  overrides: Partial<CoefficientComponent>
): CoefficientComponent {
  return {
    category: 'mandatory',
    credits: 4,
    grade: 'A',
    name: 'Geometria Analítica',
    period: '1',
    status: 'APR',
    year: '2025',
    ...overrides,
  };
}

describe('CoefficientsDomain', () => {
  const domain = new CoefficientsDomain();

  it('counts every attempt in CR and only the best grade in CA', () => {
    const coefficients = domain.calculate(
      [
        buildComponent({ grade: 'D' }),
        buildComponent({ grade: 'B', name: 'GEOMETRIA ANALÍTICA' }),
      ],
      requirements
    );

    expect(coefficients?.cr).toBe(2);
    expect(coefficients?.ca).toBe(3);
    expect(coefficients?.cp).toBe(0.2);
  });

  it('caps free credits and counts extra limited credits as free', () => {
    const extraLimited = domain.calculate(
      [buildComponent({ category: 'limited', credits: 8 })],
      requirements
    );
    const extraFree = domain.calculate(
      [buildComponent({ category: 'free', credits: 8 })],
      requirements
    );

    expect(extraLimited?.cp).toBe(0.4);
    expect(extraFree?.cp).toBe(0.2);
  });

  it('counts approvals without grade in CP but not failures or enrollments', () => {
    const coefficients = domain.calculate(
      [
        buildComponent({ name: 'one' }),
        buildComponent({ grade: '-', name: 'two', status: 'DISP' }),
        buildComponent({ grade: 'F', name: 'three', status: 'REP' }),
        buildComponent({ grade: '-', name: 'four', status: 'MATR' }),
      ],
      requirements
    );

    expect(coefficients?.cr).toBe(2);
    expect(coefficients?.cp).toBe(0.4);
  });

  it('uses only earlier seasons and omits the first one', () => {
    const coefficientsBySeason = domain.calculateBySeason(
      [
        buildComponent({ grade: 'A', name: 'one' }),
        buildComponent({ grade: 'C', name: 'two', period: '2' }),
        buildComponent({ grade: 'F', name: 'three', year: '2026' }),
      ],
      requirements
    );

    expect(coefficientsBySeason['2025:1']).toBeUndefined();
    expect(coefficientsBySeason['2025:2']?.cr).toBe(4);
    expect(coefficientsBySeason['2026:1']?.cr).toBe(3);
  });

  it('calculates term and accumulated coefficients for history terms', () => {
    const coefficientsBySeason = domain.calculateHistoryBySeason(
      [
        buildComponent({ grade: 'A', name: 'one' }),
        buildComponent({ grade: 'C', name: 'two', period: '2' }),
      ],
      requirements
    );

    expect(coefficientsBySeason['2025:1']).toEqual({
      accumulatedCredits: 4,
      approvedPercentage: 1,
      caAccumulated: 4,
      caTerm: 4,
      cpAccumulated: 4 / 20,
      crAccumulated: 4,
      crTerm: 4,
      periodCredits: 4,
    });
    expect(coefficientsBySeason['2025:2']).toEqual({
      accumulatedCredits: 8,
      approvedPercentage: 1,
      caAccumulated: 3,
      caTerm: 2,
      cpAccumulated: 8 / 20,
      crAccumulated: 3,
      crTerm: 2,
      periodCredits: 4,
    });
  });
});
