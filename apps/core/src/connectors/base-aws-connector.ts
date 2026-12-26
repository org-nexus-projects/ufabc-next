import type { Client } from '@aws-sdk/types';
import type { Logger } from 'pino';

import type { AppContext } from '@/utils/context.js';
import { getClassLogger } from '@/utils/logger.js';

export abstract class BaseAWSConnector<TClient extends Client<any, any, any>> {
  protected readonly client: TClient;
  protected readonly logger: Logger;

  constructor(context: AppContext, client: TClient) {
    this.client = client;
    this.logger = getClassLogger(this, {
      globalTraceId: context.globalTraceId,
    });
  }

  protected async sendLogged<TOutput extends { $metadata?: object }>(
    commandName: string,
    send: () => Promise<TOutput>
  ) {
    this.logger.info(
      { command: commandName, service: this.client.constructor.name },
      'AWS Request'
    );

    try {
      const output = await send();

      this.logger.info(
        { command: commandName, metadata: output.$metadata },
        'AWS Response Success'
      );

      return output;
    } catch (error) {
      this.logger.error({ command: commandName, error }, 'AWS Request Failed');
      throw error;
    }
  }
}
