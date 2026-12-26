import type { Logger } from 'pino';

import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

export abstract class BaseService {
  protected readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = logger.child({
      component: this.constructor.name,
      globalTraceId: context.globalTraceId,
    });
  }
}
