import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { ArchiveExtractionService } from '@/services/archive-extraction-service.js';
import { AppContext } from '@/utils/context.js';

export const archiveExtractionJob = defineJob(JOB_NAMES.ARCHIVE_EXTRACTION)
  .input(
    z.object({
      archiveId: z.string(),
      globalTraceId: z.string().optional(),
    })
  )
  .concurrency(2)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const { archiveId } = job.data;

    const archiveExtractionService = new ArchiveExtractionService(context);
    const response = await archiveExtractionService.extractArchive(archiveId);
    return response;
  });
