import { describe, expect, it } from 'vitest';

import { dedupeByStudent, rankKicks } from '../../src/utils/kicks-ranking.js';
import type { KicksCandidate } from '../../src/utils/kicks-ranking.js';

/**
 * Fixtures reais de 2026-3 (schema `prograd`, tabela `classificacao`).
 */

// NA1ESTG025-17SB: CP empatado em 1.000000, CA decide a ordem
// (fila dos 20 %: pos 19..26, CA 3.3351 -> 2.2416).
const CP_TIE_TURMA = 'NA1ESTG025-17SB';
const CP_TIE = [
  { ca: 3.3351, cp: 1, pos: 19, ra: '11202230460', studentId: 11_202_230_460 },
  { ca: 3.2722, cp: 1, pos: 20, ra: '11202232140', studentId: 11_202_232_140 },
  { ca: 3.2132, cp: 1, pos: 21, ra: '11202130724', studentId: 11_202_130_724 },
  { ca: 3.051, cp: 1, pos: 22, ra: '11202130320', studentId: 11_202_130_320 },
  { ca: 2.9548, cp: 1, pos: 23, ra: '11202230551', studentId: 11_202_230_551 },
  { ca: 2.9478, cp: 1, pos: 24, ra: '11202130102', studentId: 11_202_130_102 },
  { ca: 2.5354, cp: 1, pos: 25, ra: '11202111133', studentId: 11_202_111_133 },
  { ca: 2.2416, cp: 1, pos: 26, ra: '11202231600', studentId: 11_202_231_600 },
];

// NA1MCCC008-23SA: 95 vagas, 334 solicitações, 7 vagas prioritárias com
// pos = 0 e sem CP/CA; o primeiro da fila tem CP 0.796900.
const PRIORITY_SOURCE = 'NA1MCCC008-23SA';
const PRIORITY = {
  ca: null,
  cp: null,
  pos: 0,
  ra: '11202620860',
  studentId: 11_202_620_860,
};
const MERIT_HEAD = {
  ca: 2.6777,
  cp: 0.7969,
  pos: 8,
  ra: '11202130151',
  studentId: 11_202_130_151,
};

// DA10BCJ0204-15SA: transferido para DA9BCJ0204-15SA (art. 17).
const TRANSFERRED_SOURCE = 'DA10BCJ0204-15SA';
const TRANSFERRED = {
  ca: 3.6562,
  cp: 0.1194,
  destino: 'DA9BCJ0204-15SA',
  pos: 33,
  ra: '11202521913',
  resultado: 'Transferido',
  studentId: 11_202_521_913,
};

function toCandidates(
  rows: Array<Partial<KicksCandidate> & { studentId: number }>
): KicksCandidate[] {
  return rows.map((row) => ({
    ca: row.ca ?? null,
    cp: row.cp ?? null,
    guaranteed: row.guaranteed ?? false,
    reserva: row.reserva ?? false,
    resultado: row.resultado ?? null,
    studentId: row.studentId,
    turno: row.turno ?? 'Noturno',
  }));
}

describe('rankKicks', () => {
  it(`${CP_TIE_TURMA}: empate de CP é decidido por CA desc`, () => {
    const shuffled = [
      CP_TIE[3],
      CP_TIE[7],
      CP_TIE[0],
      CP_TIE[5],
      CP_TIE[1],
      CP_TIE[4],
      CP_TIE[6],
      CP_TIE[2],
    ];

    const ranked = rankKicks(toCandidates(shuffled), 'noturno');

    expect(ranked.map((student) => student.ca)).toEqual([
      3.3351, 3.2722, 3.2132, 3.051, 2.9548, 2.9478, 2.5354, 2.2416,
    ]);
  });

  it('CP manda antes de CA (quem tem CP maior fica à frente)', () => {
    const ranked = rankKicks(
      toCandidates([
        { ca: 4, cp: 0.5, studentId: 1 },
        { ca: 2.2416, cp: 1, studentId: 2 },
      ]),
      'noturno'
    );

    expect(ranked.map((student) => student.studentId)).toEqual([2, 1]);
  });

  it(`${PRIORITY_SOURCE}: vaga garantida (pos = 0) fica no topo, sem CP/CA`, () => {
    const ranked = rankKicks(
      toCandidates([
        { ca: 2.1, cp: 0.9105, studentId: 99 },
        { ...MERIT_HEAD, reserva: true },
        { ...PRIORITY, guaranteed: true },
      ]),
      'noturno'
    );

    expect(ranked[0].studentId).toBe(PRIORITY.studentId);
    // quem tem vínculo OB vem antes da fila de mérito
    expect(ranked[1].studentId).toBe(MERIT_HEAD.studentId);
    expect(ranked[2].studentId).toBe(99);
  });

  it(`${PRIORITY_SOURCE}: a fila dos 80 % (vínculo OB) é ordenada por CP`, () => {
    // pos 8: CP 0.796900 / CA 2.677700 · pos 9: CP 0.717600 / CA 2.587400
    const ranked = rankKicks(
      toCandidates([
        { ca: 2.5874, cp: 0.7176, reserva: true, studentId: 11_202_131_394 },
        { ca: 2.6777, cp: 0.7969, reserva: true, studentId: 11_202_130_151 },
      ]),
      'noturno'
    );

    expect(ranked.map((student) => student.studentId)).toEqual([
      11_202_130_151, 11_202_131_394,
    ]);
  });

  it('sem coeficiente na fila de mérito fica no fim', () => {
    const ranked = rankKicks(
      toCandidates([
        { ca: null, cp: null, studentId: 1 },
        { ca: 1, cp: 0.1, studentId: 2 },
      ]),
      'noturno'
    );

    expect(ranked.map((student) => student.studentId)).toEqual([2, 1]);
  });

  it(`${TRANSFERRED_SOURCE}: Transferido (art. 17) não entra na fila de chute`, () => {
    const ranked = rankKicks(
      toCandidates([{ ...TRANSFERRED }, { ca: 1, cp: 0.1, studentId: 1 }]),
      'noturno'
    );

    expect(ranked.map((student) => student.studentId)).toEqual([1]);
  });

  it('mesmo turno da turma vem antes, mesmo com CP menor', () => {
    const ranked = rankKicks(
      toCandidates([
        { ca: 3, cp: 0.9, studentId: 1, turno: 'Matutino' },
        { ca: 1, cp: 0.1, studentId: 2, turno: 'Noturno' },
      ]),
      'noturno'
    );

    expect(ranked.map((student) => student.studentId)).toEqual([2, 1]);
  });

  it('aluno com dois vínculos ocupa a vaga pelo vínculo mais favorável', () => {
    const ranked = rankKicks(
      toCandidates([
        { ca: 2.1, cp: 0.27, studentId: 7, turno: 'Noturno' },
        { ca: 2.7, cp: 1, studentId: 7, turno: 'Noturno' },
        { ca: 2.1, cp: 0.4, studentId: 9, turno: 'Noturno' },
      ]),
      'noturno'
    );

    const unique = dedupeByStudent(ranked);

    expect(unique).toHaveLength(2);
    expect(unique[0].studentId).toBe(7);
    expect(unique[0].cp).toBe(1);
    expect(unique[1].studentId).toBe(9);
  });
});
