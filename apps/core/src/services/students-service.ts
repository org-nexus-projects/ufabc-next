import { currentQuad } from '@next/utils';

import { StudentRecordNotFound } from '@/errors/custom-errors.js';
import { StudentMapper } from '@/mappers/student-mapper.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class StudentsService extends BaseService {
  private readonly historiesRepository: HistoriesRepository;
  private readonly studentMapper: StudentMapper;
  private readonly studentsRepository: StudentsRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.historiesRepository = new HistoriesRepository(context);
    this.studentMapper = new StudentMapper();
    this.studentsRepository = new StudentsRepository(context);
    this.usersRepository = new UsersRepository(context);
  }

  async getStudent(login: string) {
    const season = currentQuad();
    const student = await this.studentsRepository.findLeanByLoginAndSeason(
      login,
      season
    );

    if (!student) {
      throw new StudentRecordNotFound();
    }

    return this.studentMapper.toMatriculaResponse(student);
  }

  async updateStudent({
    graduationId,
    login,
    studentId,
  }: {
    graduationId: number;
    login: string;
    studentId: number;
  }) {
    const season = currentQuad();
    const ra = await this.usersRepository.findRaByLogin(login);

    if (ra === null) {
      throw new StudentRecordNotFound();
    }

    const student = await this.studentsRepository.findByRaAndSeason(ra, season);
    if (!student) {
      throw new StudentRecordNotFound();
    }

    const history = await this.historiesRepository.findLatestDisciplinasByRa(
      student.ra
    );
    if (!history) {
      throw new StudentRecordNotFound();
    }

    await this.studentsRepository.updateMatriculaByRaAndSeason(
      student.ra,
      season,
      studentId,
      graduationId
    );

    return this.studentMapper.toUpdateResponse(studentId, history.disciplinas);
  }
}
