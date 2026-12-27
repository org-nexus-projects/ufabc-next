import { Client } from '@notionhq/client';
import type { CreatePageParameters } from '@notionhq/client/build/src/api-endpoints.js';
import type { Logger } from 'pino';

import { Config } from '@/config.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

type UploadImageInput = {
  content: Buffer;
  filename: string;
  mimeType: string;
};

const client = new Client({ auth: Config.NOTION_INTEGRATION_SECRET });

export class NotionConnector {
  private readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = logger.child({
      component: 'NotionConnector',
      globalTraceId: context.globalTraceId,
      module: 'connectors',
    });
  }

  async uploadImage({ content, filename, mimeType }: UploadImageInput) {
    const fileUpload = await client.request<{ id: string; upload_url: string }>(
      {
        body: { filename, mode: 'single_part' },
        method: 'post',
        path: 'file_uploads',
      }
    );

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(content)], { type: mimeType });
    formData.append('file', blob, filename);

    const response = await fetch(fileUpload.upload_url, {
      body: formData,
      headers: {
        Authorization: `Bearer ${Config.NOTION_INTEGRATION_SECRET}`,
        'Notion-Version': '2022-06-28',
      },
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Notion image upload failed: ${response.status}`);
    }

    return fileUpload.id;
  }

  async createPage(properties: CreatePageParameters['properties']) {
    const page = await client.pages.create({
      parent: { database_id: Config.NOTION_DATABASE_ID },
      properties,
    });

    this.logger.info({ pageId: page.id }, 'Notion page created');

    return page.id;
  }
}
