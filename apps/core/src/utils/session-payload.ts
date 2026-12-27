import type { Types } from 'mongoose';

import type { User } from '@/models/User.js';

type SessionUser = Pick<User, 'confirmed' | 'email' | 'permissions' | 'ra'> & {
  _id: Types.ObjectId;
};

export function buildSessionPayload(user: SessionUser) {
  const session = {
    _id: user._id,
    confirmed: user.confirmed,
    permissions: user.permissions,
  };

  if (!user.confirmed) {
    return session;
  }

  return { ...session, email: user.email, ra: user.ra };
}
