import type { FastifyRequest } from 'fastify';

import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { Unauthenticated } from '@/errors/custom-errors.js';
import { studentSessionClaimsSchema } from '@/schemas/v2/auth-sessions.js';
import type { StudentIdentity } from '@/schemas/v2/auth-sessions.js';

import { RequestAuthEngine } from './auth-engine.js';

export class StudentAuthEngine extends RequestAuthEngine {
  issueToken(identity: StudentIdentity) {
    return this.jwt.student.sign({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: identity.ra,
      scope: STUDENT_SESSION_SCOPE,
      src: identity.provider,
      sub: identity.login,
    });
  }

  authenticate = async (request: FastifyRequest) => {
    try {
      const decoded = await request.studentJwtVerify<unknown>();
      const parsed = studentSessionClaimsSchema.safeParse(decoded);

      if (!parsed.success) {
        throw new Unauthenticated();
      }

      request.student = {
        login: parsed.data.sub,
        provider: parsed.data.src,
        ra: parsed.data.ra,
      };
    } catch {
      throw new Unauthenticated();
    }
  };
}
