import { createHash } from 'node:crypto';

import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import type {
  ParserAuthCredentials,
  ParserAuthIdentity,
  ParserAuthProvider,
} from '@/connectors/ufabc-parser.js';
import {
  INVALID_STUDENT_SESSION_CACHE_TTL,
  STUDENT_SESSION_CACHE_TTL,
} from '@/constants.js';
import { StudentSessionDomain } from '@/domains/student-session-domain.js';
import { InvalidStudentSession } from '@/errors/custom-errors.js';
import type { AuthSessionBody } from '@/schemas/v2/auth-sessions.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

type SessionCache = {
  getJSON: (key: string) => Promise<CachedSession | null>;
  setJSON: (key: string, value: CachedSession, ttl: string) => Promise<unknown>;
};

type CachedSession =
  | { valid: false }
  | { identity: ParserAuthIdentity; valid: true };

export class AuthSessionService extends BaseService {
  private readonly parserConnector: UfabcParserConnector;
  private readonly sessionDomain = new StudentSessionDomain();

  constructor(context: AppContext) {
    super(context);
    this.parserConnector = new UfabcParserConnector(context);
  }

  async createSession(body: AuthSessionBody, cache: SessionCache) {
    const cacheKey = this.getCacheKey(body);
    const cached = await cache.getJSON(cacheKey);

    if (cached) {
      if (!cached.valid) {
        throw new InvalidStudentSession();
      }

      return this.createToken(cached.identity, body.provider);
    }

    try {
      const session = await this.parserConnector.validateSession(
        body.provider,
        body.credentials
      );
      const { identity } = session;

      if (identity.login === null || identity.login.length === 0) {
        throw new InvalidStudentSession();
      }

      await cache.setJSON(
        cacheKey,
        { identity, valid: true } satisfies CachedSession,
        STUDENT_SESSION_CACHE_TTL
      );

      return this.createToken(identity, body.provider);
    } catch (error) {
      if (error instanceof InvalidStudentSession) {
        await cache.setJSON(
          cacheKey,
          { valid: false } satisfies CachedSession,
          INVALID_STUDENT_SESSION_CACHE_TTL
        );
      }

      throw error;
    }
  }

  private createToken(
    identity: ParserAuthIdentity,
    provider: ParserAuthProvider
  ) {
    if (!identity.login) {
      throw new InvalidStudentSession();
    }

    return {
      token: this.sessionDomain.createToken({
        login: identity.login,
        provider,
        ra: identity.ra,
      }),
    };
  }

  private getCacheKey(body: AuthSessionBody) {
    return AuthSessionService.hashCredentials(body.provider, body.credentials);
  }

  private static hashCredentials(
    provider: ParserAuthProvider,
    credentials: ParserAuthCredentials
  ) {
    const rawCredential = [
      provider,
      credentials.sessionId,
      credentials.viewId ?? '',
      credentials.sessKey ?? '',
    ].join(':');

    return createHash('sha256').update(rawCredential).digest('hex');
  }
}
