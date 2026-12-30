import { describe, expect, it, vi } from 'vitest';

import { StudentRecordNotFound } from '@/errors/custom-errors.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import { StudentsService } from '@/services/students-service.js';
import { AppContext } from '@/utils/context.js';

const identity = {
  login: 'aluno.teste',
  provider: 'matricula' as const,
  ra: null,
};

describe('StudentsService', () => {
  it('returns the mapped student graduations for the token login', async () => {
    const findStudent = vi
      .spyOn(StudentsRepository.prototype, 'findLeanByLoginAndSeason')
      .mockResolvedValue({
        cursos: [
          {
            cp: 5,
            cr: 6,
            ind_afinidade: 0.5,
            nome_curso: 'Course Test',
            turno: 'Matutino',
          },
        ],
        ra: 11202332364,
      } as never);

    const service = new StudentsService(new AppContext());
    const result = await service.getStudent(identity);

    expect(findStudent).toHaveBeenCalledWith(
      identity.login,
      expect.any(String)
    );
    expect(result).toMatchObject({
      graduations: [
        {
          affinity: 0.5,
          cp: 5,
          cr: 6,
          name: 'Course Test',
          shift: 'Matutino',
        },
      ],
      ra: 11202332364,
    });
  });

  it('resolves the RA from the repository when the token has none', async () => {
    vi.spyOn(UsersRepository.prototype, 'findRaByLogin').mockResolvedValue(
      11202332364
    );
    vi.spyOn(
      StudentsRepository.prototype,
      'findByRaAndSeason'
    ).mockResolvedValue({ ra: 11202332364 } as never);
    vi.spyOn(
      HistoriesRepository.prototype,
      'findLatestDisciplinasByRa'
    ).mockResolvedValue({
      disciplinas: [{ conceito: 'A', disciplina: 'Subject A' }],
    } as never);
    const updateMatricula = vi
      .spyOn(StudentsRepository.prototype, 'updateMatriculaByRaAndSeason')
      .mockResolvedValue();

    const service = new StudentsService(new AppContext());
    const result = await service.updateStudent({
      graduationId: 10,
      identity,
      studentId: 20,
    });

    expect(updateMatricula).toHaveBeenCalledWith(
      11202332364,
      expect.any(String),
      20,
      10
    );
    expect(result).toEqual({
      components: [{ conceito: 'A', disciplina: 'Subject A' }],
      studentId: 20,
    });
  });

  it('throws a custom not-found error when the student record is missing', async () => {
    vi.spyOn(
      StudentsRepository.prototype,
      'findLeanByLoginAndSeason'
    ).mockResolvedValue(null);

    const service = new StudentsService(new AppContext());

    await expect(service.getStudent(identity)).rejects.toBeInstanceOf(
      StudentRecordNotFound
    );
  });
});
