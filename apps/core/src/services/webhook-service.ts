import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import type { UfabcParserWebhook } from '@/schemas/v2/webhook/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class WebhookService extends BaseService {
  private readonly queueConnector: QueueConnector;

  constructor(context: AppContext) {
    super(context);
    this.queueConnector = new QueueConnector(context);
  }

  async acceptDelivery(webhook: UfabcParserWebhook) {
    const { deliveryId, event } = webhook;

    await this.queueConnector.dispatch(
      JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING,
      webhook
    );

    this.logger.info(
      { deliveryId, event, jobName: JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING },
      'Webhook accepted and queued for processing'
    );

    return { deliveryId, received: true };
  }

  async routeEvent({ data, deliveryId, event, timestamp }: UfabcParserWebhook) {
    this.logger.info({ deliveryId, event }, 'Routing UFABC Parser webhook');

    if (event === 'student.synced' || event === 'student.failed') {
      await this.queueConnector.dispatch(JOB_NAMES.STUDENT_SYNC_PROCESSING, {
        data,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'component.created' || event === 'component.updated') {
      await this.queueConnector.dispatch(JOB_NAMES.COMPONENTS_PROCESSING, {
        data,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'component.enrollments_updated') {
      await this.queueConnector.dispatch(
        JOB_NAMES.UPDATE_COMPONENT_ENROLLMENTS,
        data
      );
      return { deliveryId, event, success: true };
    }

    if (event === 'teacher.created') {
      await this.queueConnector.dispatch(JOB_NAMES.TEACHER_CREATED, {
        data,
        deliveryId,
        event,
        timestamp,
      });
      return { deliveryId, event, success: true };
    }

    if (event === 'class.settled') {
      await this.queueConnector.dispatch(
        JOB_NAMES.PROCESS_SETTLED_ENROLLMENTS,
        { data, deliveryId, event, timestamp }
      );
      return { deliveryId, event, success: true };
    }

    throw new Error(`Unsupported event: ${event}`);
  }
}
