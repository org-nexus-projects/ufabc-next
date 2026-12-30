import type { FastifyRequest } from 'fastify';
import type { Types } from 'mongoose';

import { SESSION_TOKEN_TTL_SECONDS } from '@/constants.js';
import { Unauthenticated } from '@/errors/custom-errors.js';
import type { User } from '@/models/User.js';

import { RequestAuthEngine } from './auth-engine.js';

type SessionUser = Pick<User, 'confirmed' | 'email' | 'permissions' | 'ra'> & {
  _id: Types.ObjectId;
};

export class WebAuthEngine extends RequestAuthEngine {
  issueToken(user: SessionUser, ttlSeconds = SESSION_TOKEN_TTL_SECONDS) {
    return this.jwt.sign(this.buildPayload(user), { expiresIn: ttlSeconds });
  }

  authenticate = async (request: FastifyRequest) => {
    try {
      await request.jwtVerify();
    } catch {
      throw new Unauthenticated();
    }
  };

  private buildPayload(user: SessionUser) {
    const session = {
      _id: user._id,
      confirmed: user.confirmed,
      permissions: user.permissions ?? [],
    };

    if (!user.confirmed) {
      return session;
    }

    return { ...session, email: user.email, ra: user.ra };
  }
}
