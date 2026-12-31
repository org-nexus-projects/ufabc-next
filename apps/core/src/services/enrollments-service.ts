import { currentQuad } from '@next/utils';

import type { TermCoefficients } from '@/domains/coefficients-domain.js';
import {
  CAMPUS_BY_CLASSROOM_SUFFIX,
  MISSING_CLASSROOM_CODES,
} from '@/constants.js';
import { EnrollmentNotFound, UserWithoutRA } from '@/errors/custom-errors.js';
import { EnrollmentMapper } from '@/mappers/enrollment-mapper.js';
import type { Enrollment } from '@/models/Enrollment.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import {
  EnrollmentsRepository,
  type EnrollmentIdentity,
} from '@/repositories/enrollments-repository.js';
import { HistoryProcessingJobsRepository } from '@/repositories/history-processing-jobs-repository.js';
import { SubjectsRepository } from '@/repositories/subjects-repository.js';
import type { ComponentData } from '@/schemas/v2/webhook/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';
import { normalizeText } from '@/utils/normalize-text.js';

import { BaseService } from './base-service.js';

type EnrollmentData = Partial<Enrollment> &
  Pick<Enrollment, 'disciplina' | 'ra'> & { season: string };

const UNGRADED_ENROLLMENT = {
  ca_acumulado: null,
  conceito: null,
  cp_acumulado: null,
  cr_acumulado: null,
};

export class EnrollmentsService extends BaseService {
  private readonly componentsRepository: ComponentsRepository;
  private readonly enrollmentMapper: EnrollmentMapper;
  private readonly enrollmentsRepository: EnrollmentsRepository;
  private readonly historyProcessingJobsRepository: HistoryProcessingJobsRepository;
  private readonly subjectsRepository: SubjectsRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.enrollmentMapper = new EnrollmentMapper();
    this.enrollmentsRepository = new EnrollmentsRepository(context);
    this.historyProcessingJobsRepository = new HistoryProcessingJobsRepository(
      context
    );
    this.subjectsRepository = new SubjectsRepository(context);
  }

  async listEnrollments(ra?: number | null) {
    const userRa = this.getUserRa(ra);
    const enrollments = await this.enrollmentsRepository.findGradedByRa(userRa);

    return this.enrollmentMapper.toListResponse(enrollments);
  }

  async findEnrollment(ra: number | null | undefined, enrollmentId: string) {
    const userRa = this.getUserRa(ra);
    const enrollment = await this.enrollmentsRepository.findPopulatedByIdAndRa(
      enrollmentId,
      userRa
    );

    if (enrollment === null) {
      throw new EnrollmentNotFound();
    }

    return this.enrollmentMapper.toResponse(enrollment);
  }

  async listComponents(ra: number | null | undefined, season?: string) {
    const userRa = this.getUserRa(ra);
    const actualSeason = season ?? currentQuad();
    const enrollments = await this.enrollmentsRepository.findByRaAndSeason(
      userRa,
      actualSeason
    );

    const ufCodTurmas: Array<string | null | undefined> = [];
    const disciplinaIds: Array<number | null | undefined> = [];
    for (const enrollment of enrollments) {
      ufCodTurmas.push(enrollment.uf_cod_turma);
      disciplinaIds.push(enrollment.disciplina_id);
    }

    const components = await this.componentsRepository.findLeanBySeasonKeys(
      actualSeason,
      ufCodTurmas,
      disciplinaIds
    );

    const data = [];
    for (const enrollment of enrollments) {
      let component;
      for (const candidate of components) {
        if (
          candidate.season === actualSeason &&
          (candidate.uf_cod_turma === enrollment.uf_cod_turma ||
            candidate.disciplina_id === enrollment.disciplina_id)
        ) {
          component = candidate;
          break;
        }
      }

      data.push(
        this.enrollmentMapper.toComponentResponse(
          enrollment,
          component,
          actualSeason
        )
      );
    }

    return data;
  }

  async syncHistoryComponent({
    coefficientsBySeason,
    component,
    historyJobId,
    ra,
  }: {
    coefficientsBySeason?: Record<string, TermCoefficients>;
    component: ComponentData;
    historyJobId?: string;
    ra: number;
  }) {
    const season = `${component.year}:${component.period}`;
    const enrollment: EnrollmentData = {
      conceito: component.grade,
      creditos: component.credits,
      disciplina: component.name.toLowerCase(),
      kind: null,
      quad: Number(component.period),
      ra,
      season,
      syncedBy: 'extension',
      turma: component.class?.slice(1, 3) ?? '',
      uf_cod_turma: component.class,
      year: Number(component.year),
    };

    const coefficients = coefficientsBySeason?.[season];
    if (coefficients !== undefined) {
      enrollment.ca_acumulado = coefficients.ca;
      enrollment.cp_acumulado = coefficients.cp ?? undefined;
      enrollment.cr_acumulado = coefficients.cr;
    }

    let offering = null;
    if (this.hasClassroomCode(component.class)) {
      enrollment.campus = this.getCampus(component.class);
      enrollment.turno = this.getShift(component.class);
      offering = await this.componentsRepository.findLeanByClassroomCode(
        season,
        component.class
      );
    }

    if (offering === null) {
      const subject = await this.findSubject(component.name, component.UFCode);
      if (subject !== null) {
        enrollment.subject = subject._id;
      }
    } else {
      enrollment.disciplina_id = offering.disciplina_id;
      enrollment.mainTeacher = offering.teoria ?? offering.pratica ?? undefined;
      enrollment.pratica = offering.pratica ?? undefined;
      enrollment.subject = offering.subject;
      enrollment.teoria = offering.teoria ?? undefined;
      enrollment.turma = offering.turma;
    }

    const enrollmentId = await this.saveEnrollment(enrollment);

    if (historyJobId !== undefined) {
      await this.historyProcessingJobsRepository.addEnrollment(
        historyJobId,
        enrollmentId
      );
    }

    return enrollmentId;
  }

  async syncSettledClasses({
    classes,
    ra,
    season,
  }: {
    classes: string[];
    ra: number;
    season: string;
  }) {
    const [year, quad] = season.split(':').map(Number);
    const missingClasses = [];

    for (const classroomCode of classes) {
      const offering = await this.componentsRepository.findLeanByClassroomCode(
        season,
        classroomCode
      );

      if (offering === null) {
        missingClasses.push(classroomCode);
        continue;
      }

      await this.saveEnrollment({
        campus: offering.campus,
        disciplina: offering.disciplina.toLowerCase(),
        disciplina_id: offering.disciplina_id,
        kind: null,
        mainTeacher: offering.teoria ?? offering.pratica ?? undefined,
        pratica: offering.pratica ?? undefined,
        quad,
        ra,
        season,
        subject: offering.subject,
        syncedBy: 'ufabc-parser',
        teoria: offering.teoria ?? undefined,
        turma: offering.turma,
        turno: offering.turno,
        uf_cod_turma: offering.uf_cod_turma,
        year,
      });
    }

    if (missingClasses.length > 0) {
      this.logger.warn(
        { missingClasses, season },
        'Components not found for settled enrollments'
      );
    }

    return {
      missingClasses,
      processed: classes.length - missingClasses.length,
    };
  }

  private async saveEnrollment(enrollment: EnrollmentData) {
    const candidates =
      await this.enrollmentsRepository.findIdentitiesByRaAndSeason(
        enrollment.ra,
        enrollment.season
      );
    const existing = this.findSameEnrollment(candidates, enrollment);

    if (existing !== null) {
      await this.enrollmentsRepository.updateById(existing._id, enrollment);
      return existing._id.toString();
    }

    const created = await this.enrollmentsRepository.create({
      ...UNGRADED_ENROLLMENT,
      ...enrollment,
    });

    return created._id.toString();
  }

  private findSameEnrollment(
    candidates: EnrollmentIdentity[],
    enrollment: EnrollmentData
  ) {
    if (this.hasClassroomCode(enrollment.uf_cod_turma)) {
      for (const candidate of candidates) {
        if (candidate.uf_cod_turma === enrollment.uf_cod_turma) {
          return candidate;
        }
      }
    }

    if (enrollment.disciplina_id) {
      for (const candidate of candidates) {
        if (candidate.disciplina_id === enrollment.disciplina_id) {
          return candidate;
        }
      }
    }

    if (enrollment.subject) {
      for (const candidate of candidates) {
        if (candidate.subject?.toString() === enrollment.subject.toString()) {
          return candidate;
        }
      }
    }

    const name = normalizeText(enrollment.disciplina);
    for (const candidate of candidates) {
      if (normalizeText(candidate.disciplina) === name) {
        return candidate;
      }
    }

    return null;
  }

  private async findSubject(name: string, componentCode: string) {
    const [subjectCode] = componentCode.split('-');
    const candidates = await this.subjectsRepository.findByNameOrCode(
      name,
      subjectCode
    );
    const normalizedName = normalizeText(name);

    for (const candidate of candidates) {
      if (normalizeText(candidate.name) === normalizedName) {
        return candidate;
      }
    }

    this.logger.warn(
      { componentCode, name },
      'No subject with this name, saving enrollment without subject'
    );

    return null;
  }

  private hasClassroomCode(
    classroomCode: string | null | undefined
  ): classroomCode is string {
    return (
      classroomCode !== null &&
      classroomCode !== undefined &&
      !MISSING_CLASSROOM_CODES.has(classroomCode)
    );
  }

  private getCampus(classroomCode: string) {
    const suffix = classroomCode.slice(-2).toUpperCase();
    const campus = CAMPUS_BY_CLASSROOM_SUFFIX.get(suffix);

    if (campus === undefined) {
      this.logger.warn(
        { classroomCode },
        'Unknown campus in classroom code, saving enrollment without campus'
      );
    }

    return campus;
  }

  private getShift(classroomCode: string) {
    if (classroomCode.toUpperCase().startsWith('N')) {
      return 'noturno';
    }

    return 'diurno';
  }

  private getUserRa(ra: number | null | undefined) {
    if (ra === null || ra === undefined || ra === 0) {
      throw new UserWithoutRA();
    }

    return ra;
  }
}
