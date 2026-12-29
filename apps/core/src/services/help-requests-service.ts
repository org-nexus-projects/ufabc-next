import type { FastifyRequest } from 'fastify';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES, MAX_HELP_IMAGE_BYTES } from '@/constants.js';
import { InvalidHelpForm } from '@/errors/custom-errors.js';
import { helpFormSchema, type HelpForm } from '@/schemas/help.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class HelpRequestsService extends BaseService {
  private readonly queueConnector: QueueConnector;

  constructor(context: AppContext) {
    super(context);
    this.queueConnector = new QueueConnector(context);
  }

  async createHelpRequest(request: FastifyRequest) {
    const form = await this.readHelpForm(request);

    await this.queueConnector.dispatch(JOB_NAMES.HELP_REQUEST, form);

    return { success: true as const };
  }

  private async readHelpForm(request: FastifyRequest): Promise<HelpForm> {
    try {
      const fields: Record<string, unknown> = {};

      const parts = request.parts({
        limits: { fileSize: MAX_HELP_IMAGE_BYTES },
      });

      for await (const part of parts) {
        if (part.type === 'field') {
          fields[part.fieldname] = part.value;
        } else if (part.fieldname === 'image') {
          const buffer = await part.toBuffer();
          fields.imageBuffer = buffer.toString('base64');
          fields.imageFilename = part.filename || 'image.png';
          fields.imageMimeType = part.mimetype;
        } else {
          part.file.resume();
        }
      }

      return helpFormSchema.parse(fields);
    } catch (error) {
      this.logger.warn({ error }, 'Invalid help form');
      throw new InvalidHelpForm();
    }
  }
}
