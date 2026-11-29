/**
 * Ordem de classificação da Resolução ConsEPE nº 260/2023, usada para prever
 * quem perde a vaga de uma turma já publicada (o "chute" da extensão).
 *
 * A ordem aplicada é a dos arts. 10 a 12:
 *
 *   1. quem tem vaga garantida (`pos = 0`: arts. 13-14 e art. 1º, §4º) vem
 *      antes de tudo e não é ordenado por coeficiente;
 *   2. depois quem tem vínculo OB com o curso ofertante (`reserva`), que é a
 *      fila dos 80 % do art. 11, ordenada por turno, CP e CA;
 *   3. por fim a fila dos 20 % do art. 12, com a mesma ordem.
 *
 * O que NÃO é modelado aqui, porque o dado não existe no Next:
 *
 * - `pos = 0` da vaga prioritária (arts. 13-14: PcD, mobilidade acadêmica, mãe
 *   de criança até 12 anos, discente acompanhado pela DEAT): não existe flag
 *   no banco. O campo `guaranteed` só é usado quando um chamador conseguir
 *   informar isso; o endpoint do `kicks` não informa hoje.
 * - O "OL" da fila dos 80 % (art. 11): o único dado de vínculo por aluno é
 *   `reserva` — "o componente é OB do curso do aluno", calculado em
 *   `getObrigatoriasFromComponents` — ou seja, opção limitada não entra.
 * - A sobra dos 80 % (art. 12, § único) muda a capacidade de cada fila, não a
 *   ordem entre elas. Este endpoint devolve ordem; o corte de vagas continua
 *   sendo aplicado no cliente.
 */

export type KicksCandidate = {
  studentId: number;
  curso?: string | null;
  turno?: string | null;
  cp?: number | null;
  ca?: number | null;
  /** vínculo OB com o curso ofertante: fila dos 80 % (art. 11) */
  reserva?: boolean;
  /** vaga garantida, `pos = 0` na classificação oficial (arts. 13-14) */
  guaranteed?: boolean;
  /**
   * `resultado` da classificação oficial, quando existir. `Transferido` (art.
   * 17) é aprovação com remanejamento e nunca entra na fila de chute. Hoje o
   * endpoint não recebe esse campo; o guarda vale para quando a classificação
   * for juntada ao dado de matrícula.
   */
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

  // sem coeficiente não pode passar na frente de quem tem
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

  // vaga garantida não é ordenada por coeficiente (arts. 13-14)
  return [...guaranteed, ...withVinculo, ...queue];
}

/**
 * Um aluno com vários vínculos aparece uma vez por curso, cada vez com o CP/CA
 * daquele vínculo. Como a lista já vem ordenada pela classificação, o primeiro
 * é o vínculo mais favorável — é ele que ocupa a vaga. `Map` sobre a lista
 * manteria o último, isto é, o pior vínculo.
 */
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
