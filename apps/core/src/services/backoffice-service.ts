import { Config } from '@/config.js';
import { BACKOFFICE_TOKEN_TTL_SECONDS } from '@/constants.js';
import type { AuthJwt } from '@/engines/auth/auth-engine.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import type { WebAuthEngine } from '@/engines/auth/web-auth-engine.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class BackofficeService extends BaseService {
  private readonly usersRepository: UsersRepository;
  private readonly webAuthEngine: WebAuthEngine;

  constructor(context: AppContext, jwt: AuthJwt) {
    super(context);
    this.usersRepository = new UsersRepository(context);
    this.webAuthEngine = new AuthFactory(context, jwt).getEngine('web');
  }

  async issueToken(email: string) {
    const isAllowed = Config.BACKOFFICE_EMAILS?.includes(email) ?? false;
    if (!isAllowed) {
      return null;
    }

    const user = await this.usersRepository.findByEmail(email);
    if (user === null) {
      return null;
    }

    return {
      token: this.webAuthEngine.issueToken(
        user,
        BACKOFFICE_TOKEN_TTL_SECONDS
      ),
    };
  }
}
