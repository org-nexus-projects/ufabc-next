import { currentQuad } from '@next/utils';

import type { AuthJwt } from '@/engines/auth/auth-engine.js';
import type { WebAuthEngine } from '@/engines/auth/web-auth-engine.js';
import type { WhatsappAuthEngine } from '@/engines/auth/whatsapp-auth-engine.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import {
  ComponentNotFound,
  InvalidWhatsappToken,
} from '@/errors/custom-errors.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class WhatsappAuthService extends BaseService {
  private readonly componentsRepository: ComponentsRepository;
  private readonly usersRepository: UsersRepository;
  private readonly webAuthEngine: WebAuthEngine;
  private readonly whatsappAuthEngine: WhatsappAuthEngine;

  constructor(context: AppContext, jwt: AuthJwt) {
    super(context);
    const authFactory = new AuthFactory(context, jwt);
    this.componentsRepository = new ComponentsRepository(context);
    this.usersRepository = new UsersRepository(context);
    this.webAuthEngine = authFactory.getEngine('web');
    this.whatsappAuthEngine = authFactory.getEngine('whatsapp');
  }

  async exchangeToken({
    component,
    token,
  }: {
    component: string;
    token: string;
  }) {
    const identity = this.whatsappAuthEngine.readToken(token);
    const user = await this.usersRepository.findByEmail(identity.email);

    if (user === null) {
      throw new InvalidWhatsappToken();
    }

    if (
      user.ra !== undefined &&
      user.ra !== null &&
      String(user.ra) !== identity.ra
    ) {
      throw new InvalidWhatsappToken();
    }

    const season = currentQuad();
    const componentDoc =
      await this.componentsRepository.findLeanByClassroomCode(
        season,
        component
      );

    if (componentDoc === null) {
      throw new ComponentNotFound(component);
    }

    const jwtToken = this.webAuthEngine.issueToken(user);

    this.logger.info(
      { userId: user._id },
      'WhatsApp auth token validated successfully'
    );

    return { token: jwtToken };
  }
}
