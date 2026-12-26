import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

export class UfabcMatriculaConnector extends BaseRequester {
  constructor(context: AppContext) {
    super(context, 'https://matricula.ufabc.edu.br');
  }

  async validateToken(sessionId: string) {
    // TOOD: finish
  }
}
