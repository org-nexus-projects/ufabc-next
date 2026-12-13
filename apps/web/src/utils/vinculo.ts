import type { VinculoHistoryPoint } from '@next/services';

const CAMPUS_LABELS: Record<string, string> = {
  sa: 'Santo André',
  sbc: 'São Bernardo do Campo',
};

const SHIFT_LABELS: Record<string, string> = {
  morning: 'Matutino',
  night: 'Noturno',
};

export const formatCampus = (campus: string | null) => {
  if (!campus) {
    return null;
  }
  return CAMPUS_LABELS[campus.toLowerCase()] ?? campus;
};

export const formatShift = (shift: string | null) => {
  if (!shift) {
    return null;
  }
  return SHIFT_LABELS[shift.toLowerCase()] ?? shift;
};

// Polyline points for a 100x28 box: one x step per season, y from the CR range.
export const buildSparklinePoints = (history: VinculoHistoryPoint[]) => {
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
};
