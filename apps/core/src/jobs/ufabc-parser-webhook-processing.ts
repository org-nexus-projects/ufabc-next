import { defineJob } from '@next/queues/client';
import { z } from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES, PARSER_WEBHOOK_SUPPORTED_EVENTS } from '@/constants.js';
import { AppContext } from '@/utils/context.js';

import {
  ClassSettledEventSchema,
  ComponentEnrollmentsUpdatedEventSchema,
  ComponentFileStatusChangeSchema,
  ComponentSateSchema,
  StudentFailedEventSchema,
  StudentSyncedEventSchema,
  TeacherCreatedEventSchema,
} from '@/schemas/ufabc-parser-webhook.js';

const studentSyncedDataSchema = StudentSyncedEventSchema.shape.data;
const studentFailedDataSchema = StudentFailedEventSchema.shape.data;
const componentStateDataSchema = ComponentSateSchema.shape.data;
const componentEnrollmentsDataSchema =
  ComponentEnrollmentsUpdatedEventSchema.shape.data;
const teacherCreatedDataSchema = TeacherCreatedEventSchema.shape.data;
const classSettledDataSchema = ClassSettledEventSchema.shape.data;

const webhookJobSchema = z.object({
  deliveryId: z.string().uuid().describe('Unique webhook delivery ID'),
  event: z.enum(PARSER_WEBHOOK_SUPPORTED_EVENTS).describe('Event type'),
  timestamp: z.string().describe('Event timestamp'),
  data: z.union([
    studentSyncedDataSchema,
    studentFailedDataSchema,
    componentEnrollmentsDataSchema,
    componentStateDataSchema,
    teacherCreatedDataSchema,
    classSettledDataSchema,
    ComponentFileStatusChangeSchema,
  ]),
});

export const ufabcParserWebhookProcessingJob = defineJob(
  JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING
)
  .input(webhookJobSchema)
  .handler(async ({ globalTraceId, job, logger }) => {
    const context = new AppContext(globalTraceId);
    const queueConnector = new QueueConnector(context);

    const { deliveryId, event, timestamp, data } = job.data;

    logger.info(
      {
        deliveryId,
        event,
      },
      'Routing UFABC Parser webhook'
    );

    if (event === 'student.synced' || event === 'student.failed') {
      await queueConnector.dispatch(JOB_NAMES.STUDENT_SYNC_PROCESSING, {
        deliveryId,
        event,
        timestamp,
        data: data as
          | z.infer<typeof studentSyncedDataSchema>
          | z.infer<typeof studentFailedDataSchema>,
      });
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    if (event === 'component.created' || event === 'component.updated') {
      await queueConnector.dispatch(JOB_NAMES.COMPONENTS_PROCESSING, {
        deliveryId,
        event,
        timestamp,
        data: data as z.infer<typeof componentStateDataSchema>,
      });
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    if (event === 'component.enrollments_updated') {
      await queueConnector.dispatch(
        JOB_NAMES.UPDATE_COMPONENT_ENROLLMENTS,
        data as z.infer<typeof componentEnrollmentsDataSchema>
      );
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    if (event === 'teacher.created') {
      await queueConnector.dispatch(JOB_NAMES.TEACHER_CREATED, {
        deliveryId,
        event,
        timestamp,
        data: data as z.infer<typeof teacherCreatedDataSchema>,
      });
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    if (event === 'class.settled') {
      await queueConnector.dispatch(JOB_NAMES.PROCESS_SETTLED_ENROLLMENTS, {
        deliveryId,
        event,
        timestamp,
        data: data as z.infer<typeof classSettledDataSchema>,
      });
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    if (event === 'parser.component_file.status_change') {
      await queueConnector.dispatch(
        JOB_NAMES.COMPONENT_FILE_PROCESSING,
        data as z.infer<typeof ComponentFileStatusChangeSchema>
      );
      return {
        success: true,
        event,
        deliveryId,
      };
    }

    throw new Error(`Unsupported event: ${event}`);
  });
