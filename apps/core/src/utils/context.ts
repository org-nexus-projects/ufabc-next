import { randomUUID } from 'node:crypto';

import { getCurrentClient } from '@/db/transactional.js';

export class AppContext {
  readonly globalTraceId: string;

  constructor(globalTraceId?: string) {
    this.globalTraceId = globalTraceId ?? randomUUID();
  }

  // A getter, not a stored client: inside @Transactional() it returns that
  // transaction, so every repository built from this context joins it.
  get db() {
    return getCurrentClient();
  }
}
