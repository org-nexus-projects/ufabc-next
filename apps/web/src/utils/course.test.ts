import { describe, expect, it } from 'vitest';

import { CourseFormatter } from './course';

const formatter = new CourseFormatter();

describe('formatCampus', () => {
  it('maps the parser enumerators to labels', () => {
    expect(formatter.formatCampus('sa')).toBe('Santo André');
    expect(formatter.formatCampus('sbc')).toBe('São Bernardo do Campo');
    expect(formatter.formatCampus(null)).toBeNull();
  });
});

describe('formatShift', () => {
  it('maps the parser enumerators to labels', () => {
    expect(formatter.formatShift('morning')).toBe('Matutino');
    expect(formatter.formatShift('night')).toBe('Noturno');
    expect(formatter.formatShift(null)).toBeNull();
  });
});

describe('buildSparklinePoints', () => {
  it('returns null when there is not enough history', () => {
    expect(formatter.buildSparklinePoints([])).toBeNull();
    expect(
      formatter.buildSparklinePoints([
        { ca: 3, cp: 0.5, cr: 3, season: '2026:1' },
      ])
    ).toBeNull();
  });

  it('spreads the seasons across the box and the CR range across the height', () => {
    const points = formatter.buildSparklinePoints([
      { ca: 3, cp: 0.5, cr: 2, season: '2025:3' },
      { ca: 3, cp: 0.5, cr: 3, season: '2026:1' },
      { ca: 3, cp: 0.5, cr: 2.5, season: '2026:2' },
    ]);

    expect(points).toBe('0,28 50,2 100,15');
  });
});
