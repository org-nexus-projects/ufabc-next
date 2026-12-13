import { describe, expect, it } from 'vitest';

import { buildSparklinePoints, formatCampus, formatShift } from './vinculo';

describe('formatCampus', () => {
  it('maps the parser enumerators to labels', () => {
    expect(formatCampus('sa')).toBe('Santo André');
    expect(formatCampus('sbc')).toBe('São Bernardo do Campo');
    expect(formatCampus(null)).toBeNull();
  });
});

describe('formatShift', () => {
  it('maps the parser enumerators to labels', () => {
    expect(formatShift('morning')).toBe('Matutino');
    expect(formatShift('night')).toBe('Noturno');
    expect(formatShift(null)).toBeNull();
  });
});

describe('buildSparklinePoints', () => {
  it('returns null when there is not enough history', () => {
    expect(buildSparklinePoints([])).toBeNull();
    expect(
      buildSparklinePoints([{ ca: 3, cp: 0.5, cr: 3, season: '2026:1' }])
    ).toBeNull();
  });

  it('spreads the seasons across the box and the CR range across the height', () => {
    const points = buildSparklinePoints([
      { ca: 3, cp: 0.5, cr: 2, season: '2025:3' },
      { ca: 3, cp: 0.5, cr: 3, season: '2026:1' },
      { ca: 3, cp: 0.5, cr: 2.5, season: '2026:2' },
    ]);

    expect(points).toBe('0,28 50,2 100,15');
  });
});
