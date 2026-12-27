import { Config } from '@/config.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

export class ExtractorConnector extends BaseRequester {
  protected override readonly redactRequestBody = true;
  private readonly headers = {
    'x-internal-token': Config.EXTRACTOR_INTERNAL_TOKEN,
    'x-service-id': Config.SERVICE_HEADER,
  };

  constructor(context: AppContext) {
    super({ context, baseURL: Config.EXTRACTOR_URL });
  }

  async extractArchive(pdfUrl: string) {
    const response = await this.request('/extract', {
      body: { pdfUrl },
      headers: this.headers,
      method: 'POST',
    });
    return response;
  }

  async summarizeComments(comments: string[]) {
    const response = await this.request('/summarize', {
      body: { comments },
      headers: this.headers,
      method: 'POST',
    });
    return response;
  }
}
