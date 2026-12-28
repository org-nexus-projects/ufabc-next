import { createHmac } from 'node:crypto';

import type { Types } from 'mongoose';
import ms from 'ms';

import { Config } from '@/config.js';
import { SESSION_TOKEN_TTL } from '@/constants.js';
import type { User } from '@/models/User.js';

type SessionUser = Pick<User, 'confirmed' | 'email' | 'permissions' | 'ra'> & {
  _id: Types.ObjectId;
};

const JWT_HEADER = Buffer.from(
  JSON.stringify({ alg: 'HS256', typ: 'JWT' })
).toString('base64url');

export class SessionDomain {
  createToken(user: SessionUser, expiresIn = SESSION_TOKEN_TTL) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const lifetimeSeconds = Math.floor(ms(expiresIn) / 1000);
    const payload = {
      ...this.buildPayload(user),
      exp: issuedAt + lifetimeSeconds,
      iat: issuedAt,
    };

    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', Config.JWT_SECRET)
      .update(`${JWT_HEADER}.${body}`)
      .digest('base64url');

    return `${JWT_HEADER}.${body}.${signature}`;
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
