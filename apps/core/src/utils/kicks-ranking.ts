export type KicksCandidate = {
  studentId: number;
  curso?: string | null;
  turno?: string | null;
  cp?: number | null;
  ca?: number | null;
  reserva?: boolean;
  guaranteed?: boolean;
  resultado?: string | null;
};

export type KicksShift = 'diurno' | 'noturno';

const TRANSFERIDO_RESULT = 'Transferido';
const MISSING_COEFFICIENT = Number.NEGATIVE_INFINITY;

function isTransferred(candidate: KicksCandidate) {
  return candidate.resultado === TRANSFERIDO_RESULT;
}

function normalizeShift(shift?: string | null): KicksShift | null {
  if (typeof shift !== 'string') {
    return null;
  }

  const firstLetter = shift.trim().toLowerCase().charAt(0);

  if (firstLetter === 'n') {
    return 'noturno';
  }

  if (firstLetter === 'm' || firstLetter === 'd') {
    return 'diurno';
  }

  return null;
}

function isSameShift(
  studentShift: string | null | undefined,
  componentShift: KicksShift
) {
  return normalizeShift(studentShift) === componentShift;
}

function toComparableNumber(value?: number | null) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  return MISSING_COEFFICIENT;
}

function compareDescending(left?: number | null, right?: number | null) {
  const leftValue = toComparableNumber(left);
  const rightValue = toComparableNumber(right);

  if (leftValue === rightValue) {
    return 0;
  }

  return leftValue > rightValue ? -1 : 1;
}

function compareByMerit<T extends KicksCandidate>(
  left: T,
  right: T,
  componentShift: KicksShift
) {
  const leftSameShift = isSameShift(left.turno, componentShift);
  const rightSameShift = isSameShift(right.turno, componentShift);

  if (leftSameShift !== rightSameShift) {
    return leftSameShift ? -1 : 1;
  }

  const cpComparison = compareDescending(left.cp, right.cp);

  if (cpComparison !== 0) {
    return cpComparison;
  }

  return compareDescending(left.ca, right.ca);
}

export function rankKicks<T extends KicksCandidate>(
  candidates: T[],
  componentShift: KicksShift
): T[] {
  const guaranteed: T[] = [];
  const withVinculo: T[] = [];
  const queue: T[] = [];

  for (const candidate of candidates) {
    if (isTransferred(candidate)) {
      continue;
    }

    if (candidate.guaranteed === true) {
      guaranteed.push(candidate);
      continue;
    }

    if (candidate.reserva === true) {
      withVinculo.push(candidate);
      continue;
    }

    queue.push(candidate);
  }

  withVinculo.sort((left, right) =>
    compareByMerit(left, right, componentShift)
  );
  queue.sort((left, right) => compareByMerit(left, right, componentShift));

  return [...guaranteed, ...withVinculo, ...queue];
}

export function dedupeByStudent<T extends { studentId: number }>(
  candidates: T[]
): T[] {
  const seen = new Set<number>();
  const unique: T[] = [];

  for (const candidate of candidates) {
    if (seen.has(candidate.studentId)) {
      continue;
    }

    seen.add(candidate.studentId);
    unique.push(candidate);
  }

  return unique;
}
