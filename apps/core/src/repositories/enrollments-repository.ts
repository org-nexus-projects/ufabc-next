import { Types } from 'mongoose';

import { GRADED_CONCEPTS } from '@/constants.js';
import type { CommentSummary } from '@/models/Comment.js';
import { EnrollmentModel, type Enrollment } from '@/models/Enrollment.js';

import { BaseRepository } from './base-repository.js';

export type EnrollmentTeacher = {
  _id: Types.ObjectId;
  name: string;
};

export type EnrollmentSubject = {
  _id: Types.ObjectId;
  creditos?: number | null;
  name: string;
};

export type LeanEnrollment = {
  _id: Types.ObjectId;
  ca_acumulado?: number | null;
  campus?: string | null;
  comments?: Array<'pratica' | 'teoria'>;
  conceito?: string | null;
  cp_acumulado?: number | null;
  cr_acumulado?: number | null;
  creditos?: number | null;
  disciplina: string;
  disciplina_id?: number | null;
  identifier?: string | null;
  pratica?: EnrollmentTeacher | null;
  praticaComment?: CommentSummary | null;
  quad: number;
  season?: string | null;
  subject?: EnrollmentSubject | null;
  teoria?: EnrollmentTeacher | null;
  teoriaComment?: CommentSummary | null;
  turma?: string | null;
  turno?: string | null;
  uf_cod_turma?: string | null;
  updatedAt: Date;
  year: number;
};

export type EnrollmentIdentity = Pick<
  Enrollment,
  'disciplina' | 'disciplina_id' | 'subject' | 'uf_cod_turma'
> & { _id: Types.ObjectId };

const ENROLLMENT_POPULATE = [
  { path: 'subject', select: 'name creditos' },
  { path: 'teoria', select: 'name' },
  { path: 'pratica', select: 'name' },
];

const ENROLLMENT_DETAIL_POPULATE = [
  ...ENROLLMENT_POPULATE,
  { path: 'teoriaComment', select: 'comment' },
  { path: 'praticaComment', select: 'comment' },
];

export class EnrollmentsRepository extends BaseRepository {
  async findById(enrollmentId: string) {
    this.logger.debug({ enrollmentId }, 'Finding enrollment by id');

    return await EnrollmentModel.findById(enrollmentId);
  }

  async countGraded() {
    this.logger.debug('Counting graded enrollments');

    return await EnrollmentModel.countDocuments({
      conceito: { $in: GRADED_CONCEPTS },
    });
  }

  async findGradedByRa(ra: number) {
    this.logger.debug({ ra }, 'Finding graded enrollments by ra');

    const enrollments = await EnrollmentModel.find({
      conceito: { $in: GRADED_CONCEPTS },
      ra,
    })
      .populate(ENROLLMENT_POPULATE)
      .lean();

    return enrollments as unknown as LeanEnrollment[];
  }

  async findPopulatedByIdAndRa(enrollmentId: string, ra: number) {
    this.logger.debug({ enrollmentId, ra }, 'Finding enrollment by id and ra');

    const enrollment = await EnrollmentModel.findOne({ _id: enrollmentId, ra })
      .populate(ENROLLMENT_DETAIL_POPULATE)
      .lean();

    return enrollment as unknown as LeanEnrollment | null;
  }

  async findIdentitiesByRaAndSeason(ra: number, season: string) {
    this.logger.debug({ season }, 'Finding enrollment identities');

    return await EnrollmentModel.find({ ra, season })
      .select('_id disciplina disciplina_id subject uf_cod_turma')
      .lean<EnrollmentIdentity[]>();
  }

  async create(enrollment: Partial<Enrollment>) {
    this.logger.debug({ season: enrollment.season }, 'Creating enrollment');

    return await EnrollmentModel.create(enrollment);
  }

  async updateById(
    enrollmentId: Types.ObjectId,
    enrollment: Partial<Enrollment>
  ) {
    this.logger.debug({ enrollmentId }, 'Updating enrollment');

    await EnrollmentModel.findByIdAndUpdate(enrollmentId, {
      $set: enrollment,
    });
  }

  async findByRaAndSeason(ra: number, season: string) {
    this.logger.debug({ ra, season }, 'Finding enrollments by ra and season');

    const enrollments = await EnrollmentModel.find({ ra, season })
      .populate([
        { path: 'teoria', select: 'name' },
        { path: 'pratica', select: 'name' },
      ])
      .lean();

    return enrollments as unknown as LeanEnrollment[];
  }
}
