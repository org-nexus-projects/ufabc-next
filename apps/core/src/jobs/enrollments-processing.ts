import { db } from '@next/db/models';
import { defineJob } from '@next/queues/client';
import { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';

import type { Enrollment } from '@/models/Enrollment.js';

import { JOB_NAMES } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';

import { upsertEnrollment } from './utils/enrollment-upsert.js';
import { findSubjectByName } from './utils/subject-resolution.js';

const jobSchema = z.object({
  ra: z.number(),
  historyJobId: z
    .string()
    .optional()
    .describe('History processing job ID to update with enrollment references'),
  component: z
    .object({
      period: z.string(),
      UFCode: z.string(),
      name: z.string().toLowerCase(),
      year: z.string(),
      status: z.string(),
      credits: z.number(),
      category: z.string(),
      grade: z.string().nullable(),
      class: z.string().optional(),
      teachers: z.array(z.any()).optional(),
    })
    .array(),
});

type Component = z.infer<typeof jobSchema>['component'][number];

export const enrollmentsProcessingJob = defineJob(
  JOB_NAMES.PROCESS_COMPONENTS_ENROLLMENTS
)
  .input(jobSchema)
  .iterator('component')
  .concurrency(5)
  .handler(async ({ job, logger }) => {
    const { ra, component, historyJobId } = job.data;

    const partialEnrollment = transformComponentToEnrollment(component);

    try {
      const enrollmentData = await buildEnrollmentData(
        ra,
        partialEnrollment,
        logger
      );

      if (!enrollmentData) {
        logger.warn(
          {
            ra,
            disciplina: partialEnrollment.disciplina,
            turma: partialEnrollment.turma,
          },
          'Could not build enrollment data for component'
        );
        return {
          success: false,
          message: 'Could not build enrollment data for component',
          skipped: true,
        };
      }

      const enrollmentId = await upsertEnrollment(enrollmentData, logger);

      if (!enrollmentId) {
        logger.warn(
          {
            ra,
            disciplina: partialEnrollment.disciplina,
            turma: partialEnrollment.turma,
          },
          'Could not build enrollment data for component'
        );
        return {
          success: false,
          message: 'Could not build enrollment data for component',
          skipped: true,
        };
      }

      if (historyJobId) {
        const historyJob =
          await db.HistoryProcessingJob.findById(historyJobId);
        if (historyJob) {
          await historyJob.addEnrollmentReferences([enrollmentId]);
        }
      }

      return {
        success: true,
        message: 'Enrollment processed successfully',
        data: {
          enrollmentId,
          disciplina: partialEnrollment.disciplina,
          ra: ra,
          turma: partialEnrollment.turma,
        },
      };
    } catch (error) {
      logger.error(
        {
          error: error instanceof Error ? error.message : String(error),
          ra,
          disciplina: partialEnrollment.disciplina,
          turma: partialEnrollment.turma,
        },
        'Failed to process current enrollment'
      );
      throw error;
    }
  });

function transformComponentToEnrollment(component: Component) {
  return {
    periodo: component.period,
    codigo: component.UFCode,
    disciplina: component.name,
    ano: Number(component.year),
    situacao: component.status,
    creditos: component.credits,
    categoria: component.category,
    conceito: component.grade,
    turma: component.class?.slice(1, 3) || '',
    uf_cod_turma: component.class,
    teachers: component.teachers || [],
  };
}

function getCampusFromTurma(turma: string | null | undefined): string | null {
  if (!turma || turma === '--' || turma === '-') {
    return null;
  }

  const campus = turma.slice(-2).toUpperCase();
  if (campus !== 'SA' && campus !== 'SB' && campus !== 'AA') {
    const error = new Error('Invalid campus') as any;
    error.cause = campus;
    throw error;
  }
  return campus === 'SA' || campus === 'AA' ? 'sa' : 'sbc';
}

function getTurnoFromTurma(turma: string | null | undefined): string | null {
  if (!turma || turma === '--' || turma === '-') {
    return null;
  }
  return turma.slice(0, 1).toUpperCase() === 'N' ? 'noturno' : 'diurno';
}

async function buildEnrollmentData(
  ra: number,
  component: ReturnType<typeof transformComponentToEnrollment>,
  log: FastifyBaseLogger
) {
  const campus = getCampusFromTurma(component.uf_cod_turma);
  const turno = getTurnoFromTurma(component.uf_cod_turma);

  const baseEnrollmentData: Partial<Enrollment> = {
    ra,
    year: component.ano,
    quad: Number(component.periodo),
    disciplina: component.disciplina.toLowerCase(),
    conceito: component.conceito,
    creditos: component.creditos,
    season: `${component.ano}:${component.periodo}`,
    kind: null,
    syncedBy: 'extension',
    turma: component.turma,
    uf_cod_turma: component.uf_cod_turma,
    campus,
    turno,
  };

  const matchingComponent = await ComponentModel.findOne({
    uf_cod_turma: baseEnrollmentData.uf_cod_turma,
    season: baseEnrollmentData.season,
  }).lean();

  if (matchingComponent) {
    log.info('Using matching class component');
    return {
      ...baseEnrollmentData,
      disciplina_id: matchingComponent.disciplina_id,
      turma: matchingComponent.turma,
      pratica: matchingComponent.pratica,
      teoria: matchingComponent.teoria,
      subject: matchingComponent.subject,
      uf_cod_turma: matchingComponent.uf_cod_turma,
    };
  }

  log.info(
    {
      disciplina: component.disciplina,
      ra,
      turma: component.turma,
      creditos: component.creditos,
      season: baseEnrollmentData.season,
      codigo: component.codigo,
    },
    'Using subject match for sync'
  );
  return buildEnrollmentFromSubject({ ...baseEnrollmentData }, component, log);
}

async function buildEnrollmentFromSubject(
  baseData: Partial<Enrollment>,
  component: any,
  log: FastifyBaseLogger
): Promise<Partial<Enrollment> | null> {
  if (!baseData.disciplina) {
    return null;
  }

  const enrollment: Partial<Enrollment> = { ...baseData };
  const normalizedCode = component.codigo.split('-')[0];
  const subject = await findSubjectByName(baseData.disciplina, normalizedCode);

  if (subject) {
    enrollment.subject = subject._id;
  } else {
    log.warn(
      {
        disciplina: baseData.disciplina,
        codigo: component.codigo,
        season: baseData.season,
      },
      'No subject with this name, saving enrollment without subject'
    );
  }

  if (
    !baseData.uf_cod_turma ||
    baseData.uf_cod_turma === '--' ||
    baseData.uf_cod_turma === '-'
  ) {
    log.warn(
      {
        component,
        baseData,
        ra: baseData.ra,
        disciplina: baseData.disciplina,
      },
      'No valid turma provided, cannot generate uf_cod_turma'
    );
  }

  return enrollment;
}
