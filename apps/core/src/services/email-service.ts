import { Config } from '@/config.js';
import { EmailConnector } from '@/connectors/email-connector.js';
import { createToken } from '@/plugins/custom/token-generator.js';
import type { AccountEmail } from '@/schemas/account-email.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const RECOVERY_URL = 'https://api.v2.ufabcnext.com/login/google';

export class EmailService extends BaseService {
  private readonly emailConnector: EmailConnector;

  constructor(context: AppContext) {
    super(context);
    this.emailConnector = new EmailConnector(context);
  }

  async sendAccountEmail({ email, kind, userId }: AccountEmail) {
    if (kind === 'Recover') {
      await this.emailConnector.sendTemplate({
        data: { recovery_google: `${RECOVERY_URL}?userId=${userId}` },
        recipient: email,
        template: 'Recover',
      });
      return;
    }

    const token = createToken(JSON.stringify({ email }), Config);
    await this.emailConnector.sendTemplate({
      data: { url: `${Config.WEB_URL}/confirm?token=${token}` },
      recipient: email,
      template: 'Confirmation',
    });
  }
}
