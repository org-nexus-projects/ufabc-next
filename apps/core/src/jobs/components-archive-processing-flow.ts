import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { ComponentArchivesService } from '@/services/component-archives-service.js';
import { ComponentsService } from '@/services/components-service.js';

const componentSchema = z.object({
  fullname: z.string(),
  id: z.number(),
  idnumber: z.string().optional(),
  shortname: z.string().optional(),
  startdate: z.number().optional(),
  viewurl: z.string().url(),
});

export const componentsArchivesProcessingJob = defineJob(
  JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING
)
  .input(
    z.object({
      component: componentSchema.array(),
      globalTraceId: z.string().optional(),
      requestingRa: z.number().int().positive().optional(),
      session: z.object({
        sessKey: z.string(),
        sessionId: z.string(),
      }),
    })
  )
  .iterator('component')
  .concurrency(3)
  .handler(async ({ job, manager }) => {
    const { component, session, requestingRa } = job.data;
    const { globalTraceId } = job.data;

    const componentsService = new ComponentsService({
      globalTraceId,
      manager,
      session,
    });

    return await componentsService.processMoodleCourse({
      course: component,
      requestingRa,
    });
  });

export const pdfDownloadJob = defineJob(
  JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF
)
  .input(
    z.object({
      component: z.string(),
      componentId: z.string(),
      globalTraceId: z.string().optional(),
      rawUrl: z.string().url(),
      session: z
        .object({
          sessKey: z.string(),
          sessionId: z.string(),
        })
        .optional(),
      sourceUrl: z.string().min(1).optional(),
    })
  )
  .concurrency(3)
  .handler(async ({ job, app }) => {
    const { rawUrl, componentId, globalTraceId, session, sourceUrl } = job.data;

    const archivesService = new ComponentArchivesService({
      globalTraceId,
      s3Connector: app.aws.s3,
      session,
    });

    return await archivesService.processArchive({
      bucket: app.config.AWS_BUCKET,
      componentId,
      rawUrl,
      sourceUrl,
    });
  });

export const archivesSummaryJob = defineJob(
  JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_SUMMARY
)
  .input(
    z.object({
      globalTraceId: z.string().optional(),
      name: z.string(),
      total: z.number(),
    })
  )
  .handler(({ job }) => {
    const { name, total, globalTraceId } = job.data;
    return {
      data: { globalTraceId, name, total },
      message: 'Archives summary',
      success: true,
    };
  });
