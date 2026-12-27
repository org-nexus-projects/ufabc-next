import { SendTemplatedEmailCommand, SESClient } from '@aws-sdk/client-ses';
import type { Logger } from 'pino';

import { Config } from '@/config.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

type SendTemplateInput = {
  recipient: string;
  template: string;
  data: Record<string, string>;
};

// Only production reaches the real SES, so other environments never email users
const client = new SESClient({
  credentials: {
    accessKeyId: Config.AWS_ACCESS_KEY_ID,
    secretAccessKey: Config.AWS_SECRET_ACCESS_KEY,
  },
  endpoint: Config.NODE_ENV === 'prod' ? undefined : Config.LOCALSTACK_ENDPOINT,
  region: Config.AWS_REGION,
});

export class EmailConnector {
  private readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = logger.child({
      component: 'EmailConnector',
      globalTraceId: context.globalTraceId,
      module: 'connectors',
    });
  }

  async sendTemplate({ recipient, template, data }: SendTemplateInput) {
    const command = new SendTemplatedEmailCommand({
      Destination: { ToAddresses: [recipient] },
      Source: 'UFABC next <contato@ufabcnext.com>',
      Template: template,
      TemplateData: JSON.stringify(data),
    });
    const response = await client.send(command);

    this.logger.info({ messageId: response.MessageId, template }, 'Email sent');
  }
}
