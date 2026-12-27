import { defineJob } from '@next/queues/client';
import { UnrecoverableError } from 'bullmq';
import z from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import { ArchiveEngine } from '@/services/archive-engine.js';
import { ComponentArchivesService } from '@/services/component-archives-service.js';
import { AppContext } from '@/utils/context.js';
import { isUniversityUrl } from '@/utils/download-url.js';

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
      enrolledCodigos: z.array(z.string()).optional(),
      session: z.object({
        sessKey: z.string(),
        sessionId: z.string(),
      }),
    })
  )
  .iterator('component')
  .concurrency(3)
  .handler(async ({ globalTraceId, job }) => {
    const { component, session, enrolledCodigos } = job.data;

    const context = new AppContext(globalTraceId);
    const queueConnector = new QueueConnector(context);
    const engine = new ArchiveEngine(context, { session });

    const teacherNames = await engine.extractTeacherNames(component.id);

    const matchedComponent = await engine.findComponentByMoodleCourse(
      component,
      teacherNames,
      enrolledCodigos
    );

    if (!matchedComponent) {
      throw new UnrecoverableError(
        `No matching component found for Moodle course: "${component.fullname}" (id: ${component.id}). ` +
          `Could not find a matching component in the system.`
      );
    }

    const componentId = matchedComponent._id.toString();

    const files = await engine.extractFiles(
      component.viewurl,
      component.id,
      componentId
    );

    if (files.length === 0) {
      return {
        data: [],
        message: 'No PDFs found in component',
        success: true,
      };
    }

    const pendingFiles: Array<{ sourceUrl: string; url: string }> = [];

    for (const file of files) {
      if (
        file.isFresh ||
        file.url === undefined ||
        !isUniversityUrl(file.url)
      ) {
        continue;
      }

      pendingFiles.push({ sourceUrl: file.sourceUrl, url: file.url });
    }

    if (pendingFiles.length === 0) {
      return {
        componentId,
        message: 'All archives are up to date',
        success: true,
      };
    }

    await queueConnector.dispatchFlow({
      children: pendingFiles.map((file) => ({
        data: {
          component: component.fullname,
          componentId,
          rawUrl: file.url,
          session,
          sourceUrl: file.sourceUrl,
        },
        name: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF,
        queueName: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF,
      })),
      data: { name: component.fullname, total: files.length },
      name: `summary-${component.fullname}`,
      queueName: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_SUMMARY,
    });

    return {
      componentId,
      flowStarted: true,
      moodleCourseId: component.id,
      success: true,
    };
  });

export const pdfDownloadJob = defineJob(
  JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF
)
  .input(
    z.object({
      component: z.string(),
      componentId: z.string(),
      rawUrl: z.string().refine(isUniversityUrl),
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
  .handler(async ({ globalTraceId, job }) => {
    const { rawUrl, componentId, session, sourceUrl } = job.data;

    const context = new AppContext(globalTraceId);
    const archivesService = new ComponentArchivesService(context, { session });

    return await archivesService.processArchive({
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
      name: z.string(),
      total: z.number(),
    })
  )
  .handler(({ globalTraceId, job }) => {
    const { name, total } = job.data;
    return {
      data: { globalTraceId, name, total },
      message: 'Archives summary',
      success: true,
    };
  });
