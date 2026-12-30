import { createHash } from 'node:crypto';

import { RedisConnector } from '@/connectors/redis.js';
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
import type { AuthJwt } from '@/engines/auth/auth-engine.js';
import type { StudentAuthEngine } from '@/engines/auth/student-auth-engine.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import { InvalidStudentSession } from '@/errors/custom-errors.js';
import type { AuthSessionBody } from '@/schemas/v2/auth-sessions.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

type CachedSession =
  | { valid: false }
  | { identity: ParserAuthIdentity; valid: true };

export class AuthSessionService extends BaseService {
  private readonly parserConnector: UfabcParserConnector;
  private readonly redisConnector: RedisConnector;
  private readonly studentAuthEngine: StudentAuthEngine;

  constructor(context: AppContext, jwt: AuthJwt) {
    super(context);
    this.parserConnector = new UfabcParserConnector(context);
    this.redisConnector = new RedisConnector(context);
    this.studentAuthEngine = new AuthFactory(context, jwt).getEngine('student');
  }

  async createSession(body: AuthSessionBody) {
    const cacheKey = AuthSessionService.hashCredentials(
      body.provider,
      body.credentials
    );
    const cached = await this.redisConnector.getJSON<CachedSession>(cacheKey);

    if (cached !== null) {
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

      await this.redisConnector.setJSON(
        cacheKey,
        { identity, valid: true } satisfies CachedSession,
        STUDENT_SESSION_CACHE_TTL
      );

      return this.createToken(identity, body.provider);
    } catch (error) {
      if (error instanceof InvalidStudentSession) {
        await this.redisConnector.setJSON(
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
    if (identity.login === null || identity.login.length === 0) {
      throw new InvalidStudentSession();
    }

    return {
      token: this.studentAuthEngine.issueToken({
        login: identity.login,
        provider,
        ra: identity.ra,
      }),
    };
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
