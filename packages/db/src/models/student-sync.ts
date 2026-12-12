import {
  type HydratedDocument,
  Schema,
  model,
  type InferSchemaType,
} from 'mongoose';

const status = [
  'created',
  'awaiting',
  'processing',
  'completed',
  'failed',
  'in_queue',
] as const;

export type OperationStatus = (typeof status)[number];

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const STUDENT_SYNC_RETENTION_DAYS = {
  finished: 180,
  unfinished: 30,
} as const;

function getStudentSyncExpiresAt(status: string, from: Date): Date {
  let days: number = STUDENT_SYNC_RETENTION_DAYS.unfinished;

  if (status === 'completed' || status === 'failed') {
    days = STUDENT_SYNC_RETENTION_DAYS.finished;
  }

  return new Date(from.getTime() + days * DAY_IN_MILLISECONDS);
}

const timelineEventSchema = new Schema(
  {
    status: {
      type: String,
      required: true,
      enum: status,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  { _id: false }
);

const studentSyncSchema = new Schema(
  {
    ra: {
      type: String,
      required: true,
      index: true,
      comment: 'Student registration number',
    },
    status: {
      type: String,
      enum: status,
      default: 'created',
      comment: 'Current operation status',
    },
    timeline: {
      type: [timelineEventSchema],
      default: [],
      comment: 'Timeline of all status changes',
    },
    payload: {
      type: Schema.Types.Mixed,
      comment: 'Raw payload data for debugging',
    },
    error: {
      type: String,
      comment: 'Error message if operation failed',
    },
    externalIds: {
      serviceId: String,
      jobId: String,
      webhookId: String,
    },
    metrics: {
      totalDuration: Number, // in milliseconds
      stepDurations: {
        type: Map,
        of: Number,
        default: new Map(),
      },
    },
    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

studentSyncSchema.pre('save', function () {
  if (this.isNew || this.isModified('status')) {
    this.expiresAt = getStudentSyncExpiresAt(this.status ?? 'created', new Date());
  }
});

studentSyncSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: 'StudentSyncTtlIndex' }
);

export type SyncStudent = InferSchemaType<typeof studentSyncSchema>;

export interface StudentSyncMethods {
  transition(
    status: OperationStatus,
    metadata?: Record<string, unknown>
  ): Promise<this>;
  markFailed(error: string, metadata?: Record<string, unknown>): Promise<this>;
}

export type StudentSyncDocument = HydratedDocument<
  SyncStudent,
  StudentSyncMethods
>;

studentSyncSchema.method(
  'transition',
  async function (
    this: StudentSyncDocument,
    status: OperationStatus,
    metadata?: Record<string, unknown>
  ) {
    const previousStatus = this.status;
    this.status = status;

    const now = new Date();

    const lastEvent = this.timeline.at(-1);

    if (lastEvent) {
      const stepDuration = now.getTime() - lastEvent.timestamp.getTime();
      const stepName = `${previousStatus}_to_${status}`;

      if (!this.metrics) {
        this.metrics = { totalDuration: 0, stepDurations: new Map() };
      }
      if (!this.metrics.stepDurations) {
        this.metrics.stepDurations = new Map();
      }

      this.metrics.stepDurations.set(stepName, stepDuration);
      this.metrics.totalDuration =
        (this.metrics.totalDuration || 0) + stepDuration;
    }

    this.timeline.push({
      status,
      timestamp: now,
      metadata: metadata || {},
    });

    return this.save();
  }
);

studentSyncSchema.method(
  'markFailed',
  function (
    this: StudentSyncDocument,
    error: string,
    metadata?: Record<string, unknown>
  ) {
    this.error = error;
    return this.transition('failed', { error, ...metadata });
  }
);

export const StudentSync = model<StudentSyncDocument>(
  'student_sync',
  studentSyncSchema
);
