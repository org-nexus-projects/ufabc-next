import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { Config } from '@/config.js';
import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
  STUDENT_SESSION_TOKEN_TTL_SECONDS,
} from '@/constants.js';

const JWT_HEADER = Buffer.from(
  JSON.stringify({ alg: 'HS256', typ: 'JWT' })
).toString('base64url');

export type StudentIdentity = {
  login: string;
  ra: string | null;
  provider: 'sigaa' | 'matricula' | 'moodle';
};

export type StudentSessionClaims = {
  aud: typeof STUDENT_SESSION_AUDIENCE;
  exp: number;
  iat: number;
  ra: string | null;
  scope: typeof STUDENT_SESSION_SCOPE;
  src: StudentIdentity['provider'];
  sub: string;
};

const studentSessionClaimsSchema = z.object({
  aud: z.literal(STUDENT_SESSION_AUDIENCE),
  exp: z.number(),
  iat: z.number(),
  ra: z.string().nullable(),
  scope: z.literal(STUDENT_SESSION_SCOPE),
  src: z.enum(['sigaa', 'matricula', 'moodle']),
  sub: z.string().min(1),
});

function sign(body: string) {
  return createHmac('sha256', Config.STUDENT_JWT_SECRET)
    .update(`${JWT_HEADER}.${body}`)
    .digest('base64url');
}

export class StudentSessionDomain {
  createToken(
    identity: StudentIdentity,
    ttlSeconds = STUDENT_SESSION_TOKEN_TTL_SECONDS
  ) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const payload: StudentSessionClaims = {
      aud: STUDENT_SESSION_AUDIENCE,
      exp: issuedAt + ttlSeconds,
      iat: issuedAt,
      ra: identity.ra,
      scope: STUDENT_SESSION_SCOPE,
      src: identity.provider,
      sub: identity.login,
    };
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');

    return `${JWT_HEADER}.${body}.${sign(body)}`;
  }

  verifyToken(token: string): StudentSessionClaims | null {
    const parts = token.split('.');

    if (parts.length !== 3) {
      return null;
    }

    const [header, body, signature] = parts;

    if (!header || !body || !signature || header !== JWT_HEADER) {
      return null;
    }

    const expected = sign(body);
    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      return null;
    }

    try {
      const decoded: unknown = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8')
      );
      const parsed = studentSessionClaimsSchema.safeParse(decoded);

      if (
        !parsed.success ||
        parsed.data.exp <= Math.floor(Date.now() / 1000)
      ) {
        return null;
      }

      return parsed.data;
    } catch {
      return null;
    }
  }
}
