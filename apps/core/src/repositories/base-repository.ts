import type { Logger } from 'pino';

import type { AppContext } from '@/utils/context.js';
import { getClassLogger } from '@/utils/logger.js';

export abstract class BaseRepository {
  protected readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = getClassLogger(this, {
      globalTraceId: context.globalTraceId,
      module: 'repositories',
    });
  }
}
