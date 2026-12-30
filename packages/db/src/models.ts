import type { HistoryProcessingJobDocument } from './models/history-processing-job.js';
import { HistoryProcessingJobModel as HistoryProcessingJob } from './models/history-processing-job.js';
import { StudentSync } from './models/student-sync.js';
import type { StudentSyncDocument } from './models/student-sync.js';

export const db = {
  HistoryProcessingJob,
  StudentSync,
};

export type DatabaseModels = typeof db;
export type { HistoryProcessingJobDocument, StudentSyncDocument };
