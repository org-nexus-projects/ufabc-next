import { Config } from '@/config.js';
import { EmailConnector } from '@/connectors/email-connector.js';
import { ConfirmationDomain } from '@/domains/confirmation-domain.js';
import { GoogleLinkDomain } from '@/domains/google-link-domain.js';
import type { AccountEmail } from '@/schemas/account-email.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const RECOVERY_URL = 'https://api.v2.ufabcnext.com/login/google';

export class EmailService extends BaseService {
  private readonly confirmationDomain = new ConfirmationDomain();
  private readonly googleLinkDomain = new GoogleLinkDomain();
  private readonly emailConnector: EmailConnector;

  constructor(context: AppContext) {
    super(context);
    this.emailConnector = new EmailConnector(context);
  }

  async sendAccountEmail({ email, kind, userId }: AccountEmail) {
    if (kind === 'Recover') {
      const recoveryUrl = new URL(RECOVERY_URL);
      recoveryUrl.searchParams.set('requesterKey', 'ufabc-next');
      recoveryUrl.searchParams.set(
        'linkToken',
        this.googleLinkDomain.createToken(userId)
      );

      await this.emailConnector.sendTemplate({
        data: { recovery_google: recoveryUrl.toString() },
        recipient: email,
        template: 'Recover',
      });
      return;
    }

    const token = this.confirmationDomain.createToken(email);
    await this.emailConnector.sendTemplate({
      data: { url: `${Config.WEB_URL}/confirm?token=${token}` },
      recipient: email,
      template: 'Confirmation',
    });
  }
}
