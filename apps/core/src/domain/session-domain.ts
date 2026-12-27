import type { FastifyInstance } from 'fastify';
import type { Types } from 'mongoose';

import { SESSION_TOKEN_TTL } from '@/constants.js';
import type { User } from '@/models/User.js';

type SessionUser = Pick<User, 'confirmed' | 'email' | 'permissions' | 'ra'> & {
  _id: Types.ObjectId;
};

export class SessionDomain {
  private readonly jwt: FastifyInstance['jwt'];

  constructor(jwt: FastifyInstance['jwt']) {
    this.jwt = jwt;
  }

  createToken(user: SessionUser, expiresIn = SESSION_TOKEN_TTL) {
    return this.jwt.sign(this.buildPayload(user), { expiresIn });
  }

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
