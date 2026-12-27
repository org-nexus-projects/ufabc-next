import { NotionConnector } from '@/connectors/notion-connector.js';
import type { HelpForm } from '@/schemas/help.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class HelpService extends BaseService {
  private readonly notionConnector: NotionConnector;

  constructor(context: AppContext) {
    super(context);
    this.notionConnector = new NotionConnector(context);
  }

  async registerRequest(form: HelpForm, requestedAt: Date) {
    const properties: Parameters<NotionConnector['createPage']>[0] = {
      card_title: { title: [{ text: { content: form.problemTitle } }] },
      Data: { date: { start: requestedAt.toISOString().slice(0, 10) } },
      Descricao: {
        rich_text: [{ text: { content: form.problemDescription } }],
      },
      Email: { email: form.email },
      Prioridade: { select: { name: 'Baixa' } },
      RA: { rich_text: [{ text: { content: form.ra } }] },
    };

    if (form.imageBuffer && form.imageFilename && form.imageMimeType) {
      const imageId = await this.notionConnector.uploadImage({
        content: Buffer.from(form.imageBuffer, 'base64'),
        filename: form.imageFilename,
        mimeType: form.imageMimeType,
      });

      // The SDK types do not cover file uploads yet
      properties.Imagem = {
        files: [
          {
            file_upload: { id: imageId },
            name: form.imageFilename,
            type: 'file_upload',
          },
        ],
      } as never;
    }

    return await this.notionConnector.createPage(properties);
  }
}
