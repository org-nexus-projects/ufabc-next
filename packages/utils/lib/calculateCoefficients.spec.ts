import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { calculateCoefficients } from './calculateCoefficients';

describe('common.lib.calculateCoefficients', () => {
  it('should calculate coefficients', () => {
    const mockedDisciplines = [
      {
        ano: 2020,
        periodo: 3,
        creditos: 3,
        categoria: 'Obrigatória',
        conceito: 'A',
      },
      {
        ano: 2020,
        periodo: 3,
        creditos: 5,
        categoria: 'Livre Escolha',
        conceito: 'A',
      },
      {
        ano: 2020,
        periodo: 3,
        creditos: 5,
        categoria: 'Obrigatória',
        conceito: 'A',
      },
      {
        ano: 2020,
        periodo: 3,
        creditos: 4,
        categoria: 'Opção Limitada',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 5,
        categoria: 'Obrigatória',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 3,
        categoria: 'Opção Limitada',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 5,
        categoria: 'Obrigatória',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 2,
        categoria: 'Opção Limitada',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 3,
        categoria: 'Livre Escolha',
        conceito: 'A',
      },
      {
        ano: 2021,
        periodo: 1,
        creditos: 5,
        categoria: 'Opção Limitada',
        conceito: 'A',
      },
    ];

    const mockedGraduation = {
      credits_total: 190,
      limited_credits_number: 70,
      free_credits_number: 30,
      mandatory_credits_number: 90,
    };

    const result: any = calculateCoefficients(
      mockedDisciplines as any,
      mockedGraduation as any
    );
    assert.deepEqual(0.089, result['2020'][3].cp_acumulado);
    assert.deepEqual(0.211, result['2021'][1].cp_acumulado);
  });

  it('should not count in-progress components as earned credits', () => {
    const inProgressDisciplines = [
      {
        ano: 2026,
        periodo: 3,
        creditos: 4,
        categoria: 'Obrigatória',
        conceito: '-',
        disciplina: 'FUV',
        codigo: 'BCN0402-15',
      },
    ];

    const graduation = {
      credits_total: 100,
      limited_credits_number: 10,
      free_credits_number: 10,
      mandatory_credits_number: 80,
    };

    const result: any = calculateCoefficients(
      inProgressDisciplines as any,
      graduation as any
    );

    assert.deepEqual(0, result['2026'][3].cp_acumulado);
    assert.deepEqual(0, result['2026'][3].percentage_approved);
    assert.deepEqual(0, result['2026'][3].period_credits);
  });
});
