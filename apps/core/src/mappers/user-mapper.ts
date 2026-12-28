import type { UserDocument } from '@/models/User.js';
import { maskEmail } from '@/utils/mask-email.js';

export class UserMapper {
  toInfoResponse(user: UserDocument, isSynced: boolean) {
    let email = user.email ?? null;
    if (email !== null && !user.confirmed) {
      email = maskEmail(email);
    }

    return {
      _id: user._id.toString(),
      active: user.active,
      confirmed: user.confirmed,
      createdAt: user._id.getTimestamp(),
      email,
      isSynced,
      oauth: user.oauth ?? null,
      permissions: user.permissions ?? [],
      ra: user.ra ?? null,
    };
  }

  toRaResponse(user: UserDocument) {
    return {
      active: user.active,
      confirmed: user.confirmed,
      ra: user.ra ?? null,
    };
  }

  toGoogleLinkResponse(linkToken: string) {
    return { linkToken };
  }

  toMessageResponse(message: string) {
    return { message };
  }

  toSessionResponse(token: string) {
    return { token };
  }
}
