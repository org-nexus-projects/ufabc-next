import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES, MAX_HELP_IMAGE_BYTES } from '@/constants.js';
import { helpFormSchema, type HelpForm } from '@/schemas/help.js';

async function readHelpForm(request: FastifyRequest) {
  const fields: Record<string, unknown> = {};

  const parts = request.parts({ limits: { fileSize: MAX_HELP_IMAGE_BYTES } });

  for await (const part of parts) {
    if (part.type === 'field') {
      fields[part.fieldname] = part.value;
    } else if (part.fieldname === 'image') {
      const buffer = await part.toBuffer();
      fields.imageBuffer = buffer.toString('base64');
      fields.imageFilename = part.filename || 'image.png';
      fields.imageMimeType = part.mimetype;
    } else {
      // An unread file would keep the request open
      part.file.resume();
    }
  }

  return helpFormSchema.parse(fields);
}

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/form',
    {
      schema: {
        tags: ['help'],
        consumes: ['multipart/form-data'],
      },
    },
    async (request, reply) => {
      let form: HelpForm;

      try {
        form = await readHelpForm(request);
      } catch (error) {
        request.log.warn({ error }, 'Invalid help form');
        return reply.code(400).send({
          success: false,
          error: 'Formulário inválido. Confira os campos e a imagem.',
        });
      }

      const queueConnector = new QueueConnector(request.context);
      await queueConnector.dispatch(JOB_NAMES.HELP_REQUEST, form);

      return reply.code(201).send({ success: true });
    }
  );
};

export default plugin;
