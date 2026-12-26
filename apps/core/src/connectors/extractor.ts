import { appConfig } from '@/utils/app-config.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

export class ExtractorConnector extends BaseRequester {
  protected override readonly redactRequestBody = true;
  private readonly headers: Record<string, string>;

  constructor(context: AppContext) {
    const config = appConfig.get();

    super(context, config.EXTRACTOR_URL);
    this.headers = {
      'x-internal-token': config.INTERNAL_TOKEN,
      'x-service-id': config.SERVICE_HEADER,
    };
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
