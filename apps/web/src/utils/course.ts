import type { CourseHistoryPoint } from '@next/services';

export class CourseFormatter {
  private readonly campusLabels = new Map<string, string>([
    ['sa', 'Santo André'],
    ['sbc', 'São Bernardo do Campo'],
  ]);

  private readonly shiftLabels = new Map<string, string>([
    ['morning', 'Matutino'],
    ['night', 'Noturno'],
  ]);

  formatCampus(campus: string | null) {
    if (!campus) {
      return null;
    }

    return this.campusLabels.get(campus.toLowerCase()) ?? campus;
  }

  formatShift(shift: string | null) {
    if (!shift) {
      return null;
    }

    return this.shiftLabels.get(shift.toLowerCase()) ?? shift;
  }

  formatCoefficient(value: number | null) {
    if (value === null || value === undefined) {
      return '-';
    }

    return value.toFixed(2);
  }

  buildSparklinePoints(history: CourseHistoryPoint[]) {
    if (history.length < 2) {
      return null;
    }

    const crValues = history.map((point) => point.cr);
    const minCr = Math.min(...crValues);
    const maxCr = Math.max(...crValues);
    const range = maxCr - minCr || 1;
    const step = 100 / (history.length - 1);

    const points = [];

    for (let index = 0; index < crValues.length; index++) {
      const x = Math.round(index * step);
      const y = Math.round(28 - ((crValues[index] - minCr) / range) * 26);
      points.push(`${x},${y}`);
    }

    return points.join(' ');
  }
}
