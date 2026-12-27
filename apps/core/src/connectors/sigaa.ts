import { Config } from '@/config.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

export class SigaaConnector extends BaseRequester {
  constructor(context: AppContext) {
    super({ context, baseURL: Config.SIGAA_URL });
  }

  async validateToken(sessionId: string) {
    const headers = new Headers();
    headers.set('Cookie', `JSESSIONID=${sessionId}`);
    const response = await this.request<string>('/sigaa/verMenuPrincipal.do', {
      headers,
      retry: 3,
      retryStatusCodes: [429],
      retryDelay: 1000,
    });
    return response;
  }
}
