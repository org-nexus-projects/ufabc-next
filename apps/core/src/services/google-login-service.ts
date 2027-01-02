import { ofetch } from 'ofetch';

import { Config } from '@/config.js';
import { UFABC_EMAIL_DOMAINS } from '@/constants.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import type { AuthJwt } from '@/engines/auth/auth-engine.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import type { WebAuthEngine } from '@/engines/auth/web-auth-engine.js';
import type { UserDocument } from '@/models/User.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { LegacyGoogleUser } from '@/schemas/v2/google-login.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

type GoogleOAuthUser = {
  email: string;
  emailFacebook: null;
  emailGoogle: string;
  facebook: null;
  google: string;
  picture: null;
};

type RequesterKey = 'ufabc-next' | 'ufabc-cronos';
type RedirectTarget = 'web' | 'web-local';

type RequesterUrls = {
  cronos: string;
  next: string;
  nextLocal: string;
};

const BYPASS_EMAILS = ['nexusterceiros@gmail.com'];
const TTL_HOURS = 1;

export class GoogleLoginService extends BaseService {
  private readonly accountTokenDomain = new AccountTokenDomain();
  private readonly usersRepository: UsersRepository;
  private readonly webAuthEngine: WebAuthEngine;

  constructor(context: AppContext, jwt: AuthJwt) {
    super(context);
    this.usersRepository = new UsersRepository(context);
    this.webAuthEngine = new AuthFactory(context, jwt).getEngine('web');
  }

  buildRedirectUrl({
    requesterKey,
    redirectTarget,
    user,
  }: {
    redirectTarget?: RedirectTarget;
    requesterKey: RequesterKey;
    user: UserDocument;
  }) {
    const jwtToken = this.webAuthEngine.issueToken(user);
    const requesterUrls: RequesterUrls = {
      cronos: Config.CRONOS_URL,
      next: Config.WEB_URL,
      nextLocal: 'http://localhost:3000',
    };
    const { baseUrl, path, params } =
      requesterKey === 'ufabc-cronos'
        ? this.getCronosRedirect({
            isUserConfirmed: user.confirmed,
            jwtToken,
            requesterUrls,
          })
        : this.getNextRedirect({
            jwtToken,
            redirectTarget,
            requesterUrls,
          });
    const redirectUrl = new URL(path, baseUrl);

    for (const [key, value] of Object.entries(params)) {
      redirectUrl.searchParams.set(key, value);
    }

    return redirectUrl;
  }

  async createOrLogin(
    oauthUser: GoogleOAuthUser,
    linkedUserId: string | null
  ) {
    let user = await this.findLoginUser(oauthUser, linkedUserId);

    if (user === null) {
      const expiresAt = new Date(Date.now() + TTL_HOURS * 60 * 60 * 1000);
      user = await this.usersRepository.createUser({
        active: true,
        expiresAt,
        oauth: {
          email: oauthUser.email,
          emailFacebook: oauthUser.emailFacebook,
          emailGoogle: oauthUser.emailGoogle,
          facebook: oauthUser.facebook,
          google: oauthUser.google,
          picture: oauthUser.picture,
        },
      });
    } else {
      user.set({
        active: true,
        oauth: {
          email: user.oauth?.email ?? oauthUser.email,
          emailFacebook:
            user.oauth?.emailFacebook ?? oauthUser.emailFacebook,
          emailGoogle: user.oauth?.emailGoogle ?? oauthUser.emailGoogle,
          facebook: user.oauth?.facebook ?? oauthUser.facebook,
          google: user.oauth?.google ?? oauthUser.google,
          picture: user.oauth?.picture ?? oauthUser.picture,
        },
      });
      user = await this.usersRepository.save(user);
    }

    return user;
  }

  async getUserDetails(accessToken: string): Promise<GoogleOAuthUser> {
    const headers = new Headers();
    headers.append('Authorization', `Bearer ${accessToken}`);

    const user = await ofetch<LegacyGoogleUser>(
      'https://www.googleapis.com/plus/v1/people/me',
      { headers }
    );
    const email = user.emails[0]?.value;
    if (!email) {
      throw new Error('Missing Google email');
    }
    if (!user.id) {
      throw new Error('Missing GoogleId');
    }

    return {
      email,
      emailFacebook: null,
      emailGoogle: email,
      facebook: null,
      google: user.id,
      picture: null,
    };
  }

  isAllowedEmail(email: string) {
    const domain = email.split('@')[1];
    return (
      (domain !== undefined && UFABC_EMAIL_DOMAINS.includes(domain)) ||
      BYPASS_EMAILS.includes(email)
    );
  }

  readGoogleLinkUserId(linkToken: string) {
    return this.accountTokenDomain.readGoogleLinkUserId(linkToken);
  }

  private async findLoginUser(
    oauthUser: GoogleOAuthUser,
    linkedUserId: string | null
  ) {
    if (linkedUserId) {
      const linkedUser = await this.usersRepository.findById(linkedUserId);
      if (linkedUser !== null) {
        return linkedUser;
      }
    }

    if (!oauthUser.email) {
      return null;
    }

    const user = await this.usersRepository.findConfirmedByEmail(
      oauthUser.email
    );
    if (user !== null) {
      return user;
    }

    const login = oauthUser.email.split('@')[0];
    return await this.usersRepository.findConfirmedByStudentLogin(login);
  }

  private getCronosRedirect({
    isUserConfirmed,
    jwtToken,
    requesterUrls,
  }: {
    isUserConfirmed: boolean;
    jwtToken: string;
    requesterUrls: RequesterUrls;
  }) {
    if (isUserConfirmed) {
      return {
        baseUrl: requesterUrls.cronos,
        params: { token: jwtToken },
        path: '/',
      };
    }

    return {
      baseUrl: requesterUrls.next,
      params: { advice: 'true' },
      path: '/signup',
    };
  }

  private getNextRedirect({
    jwtToken,
    redirectTarget,
    requesterUrls,
  }: {
    jwtToken: string;
    redirectTarget?: RedirectTarget;
    requesterUrls: RequesterUrls;
  }) {
    return {
      baseUrl:
        redirectTarget === 'web-local'
          ? requesterUrls.nextLocal
          : requesterUrls.next,
      params: { token: jwtToken },
      path: '/login',
    };
  }
}
