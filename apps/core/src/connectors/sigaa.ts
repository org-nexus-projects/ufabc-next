import type { Config } from '@/plugins/external/config.js';

import { BaseRequester } from './base-requester.js';

export class SigaaConnector extends BaseRequester {
  constructor(config: Pick<Config, 'SIGAA_URL'>, globalTraceId?: string) {
    super(config.SIGAA_URL, globalTraceId);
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
