import { z } from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { RedisConnector } from '@/connectors/redis.js';
import { JOB_NAMES } from '@/constants.js';
import {
  ClassSettledEventSchema,
  ComponentEnrollmentsUpdatedEventSchema,
  ComponentFileStatusChangeSchema,
  ComponentSateSchema,
  StudentFailedEventSchema,
  StudentSyncedEventSchema,
  TeacherCreatedEventSchema,
} from '@/schemas/ufabc-parser-webhook.js';
import type { UfabcParserWebhookJob } from '@/schemas/ufabc-parser-webhook.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const studentSyncedDataSchema = StudentSyncedEventSchema.shape.data;
const studentFailedDataSchema = StudentFailedEventSchema.shape.data;
const componentStateDataSchema = ComponentSateSchema.shape.data;
const componentEnrollmentsDataSchema =
  ComponentEnrollmentsUpdatedEventSchema.shape.data;
const teacherCreatedDataSchema = TeacherCreatedEventSchema.shape.data;
const classSettledDataSchema = ClassSettledEventSchema.shape.data;

export class ParserWebhookService extends BaseService {
  private readonly context: AppContext;
  private readonly redisConnector: RedisConnector;

  constructor(context: AppContext) {
    super(context);
    this.context = context;
    this.redisConnector = new RedisConnector(context);
  }

  async receiveWebhook({
    data,
    deliveryId,
    event,
    timestamp,
  }: UfabcParserWebhookJob) {
    const isDuplicate = await this.redisConnector.getJSON<string>(
      `webhook:${deliveryId}`
    );

    if (isDuplicate !== null) {
      this.logger.info({ deliveryId }, 'Duplicate webhook delivery detected');
      return {
        ignored: true,
        message: 'Duplicate delivery',
        received: true,
      };
    }

    await this.redisConnector.setJSON(
      `webhook:${deliveryId}`,
      'processed',
      '24h'
    );

    const queueConnector = new QueueConnector(this.context);
    await queueConnector.dispatch(JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING, {
      data,
      deliveryId,
      event,
      timestamp,
    });

    this.logger.info(
      { deliveryId, jobName: JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING },
      'Webhook accepted and queued for processing'
    );

    return {
      deliveryId,
      received: true,
    };
  }

  async routeWebhook({
    data,
    deliveryId,
    event,
    timestamp,
  }: UfabcParserWebhookJob) {
    this.logger.info({ deliveryId, event }, 'Routing UFABC Parser webhook');
    const queueConnector = new QueueConnector(this.context);

    if (event === 'student.synced' || event === 'student.failed') {
      await queueConnector.dispatch(JOB_NAMES.STUDENT_SYNC_PROCESSING, {
        data: data as
          | z.infer<typeof studentSyncedDataSchema>
          | z.infer<typeof studentFailedDataSchema>,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'component.created' || event === 'component.updated') {
      await queueConnector.dispatch(JOB_NAMES.COMPONENTS_PROCESSING, {
        data: data as z.infer<typeof componentStateDataSchema>,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'component.enrollments_updated') {
      await queueConnector.dispatch(
        JOB_NAMES.UPDATE_COMPONENT_ENROLLMENTS,
        data as z.infer<typeof componentEnrollmentsDataSchema>
      );
      return { deliveryId, event, success: true };
    }

    if (event === 'teacher.created') {
      await queueConnector.dispatch(JOB_NAMES.TEACHER_CREATED, {
        data: data as z.infer<typeof teacherCreatedDataSchema>,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'class.settled') {
      await queueConnector.dispatch(
        JOB_NAMES.PROCESS_SETTLED_ENROLLMENTS,
        {
          data: data as z.infer<typeof classSettledDataSchema>,
          deliveryId,
          event,
          timestamp,
        }
      );
      return { deliveryId, event, success: true };
    }

    if (event === 'parser.component_file.status_change') {
      await queueConnector.dispatch(
        JOB_NAMES.COMPONENT_FILE_PROCESSING,
        data as z.infer<typeof ComponentFileStatusChangeSchema>
      );
      return { deliveryId, event, success: true };
    }

    throw new Error(`Unsupported event: ${event}`);
  }
}
