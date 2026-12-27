import { Config } from '@/config.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

export class UfabcMatriculaConnector extends BaseRequester {
  constructor(context: AppContext) {
    super({ context, baseURL: Config.UFABC_MATRICULA_URL });
  }

  async validateToken(sessionId: string) {
    // TOOD: finish
  }
}
