import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

import { Types } from 'mongoose';
import { z } from 'zod';

import { Config } from '@/config.js';
import { GOOGLE_LINK_TOKEN_TTL_SECONDS } from '@/constants.js';

type TokenPayload = {
  data: string;
  expiresAt: number;
};

const googleLinkSchema = z.object({
  purpose: z.literal('google-link'),
  userId: z.string().refine((value) => Types.ObjectId.isValid(value)),
});

const confirmationPayloadSchema = z.object({
  email: z.email(),
});

export class AccountTokenDomain {
  createConfirmationToken(email: string) {
    return this.createToken(JSON.stringify({ email }));
  }

  readConfirmationEmail(token: string) {
    try {
      const payload = JSON.parse(this.verifyToken(token));
      const parsed = confirmationPayloadSchema.safeParse(payload);

      if (!parsed.success) {
        return null;
      }

      return parsed.data.email;
    } catch {
      return null;
    }
  }

  createGoogleLinkToken(userId: string) {
    const payload = JSON.stringify({ purpose: 'google-link', userId });
    return this.createToken(payload, GOOGLE_LINK_TOKEN_TTL_SECONDS);
  }

  readGoogleLinkUserId(linkToken: string) {
    try {
      const payload = JSON.parse(this.verifyToken(linkToken));
      return googleLinkSchema.parse(payload).userId;
    } catch {
      return null;
    }
  }

  createToken(text: string, ttlSeconds = 3600) {
    if (!text || typeof text !== 'string') {
      throw new Error('Invalid input: text must be a non-empty string');
    }
    if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
      throw new Error('Invalid TTL: must be a positive integer');
    }

    const algorithm = 'aes-256-gcm';
    const ivLength = 12;
    const authTagLength = 16;

    const key = createHash('sha256').update(Config.JWT_SECRET).digest();

    const payload: TokenPayload = {
      data: text,
      expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
    };

    const iv = randomBytes(ivLength);
    const cipher = createCipheriv(algorithm, key, iv, {
      authTagLength,
    });

    const jsonPayload = JSON.stringify(payload);
    const encrypted = Buffer.concat([
      cipher.update(jsonPayload, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const tokenComponents = {
      iv: iv.toString('base64'),
      data: encrypted.toString('base64'),
      tag: authTag.toString('base64'),
    };

    return Buffer.from(JSON.stringify(tokenComponents)).toString('base64');
  }

  verifyToken(token: string) {
    try {
      const components = JSON.parse(
        Buffer.from(token, 'base64').toString('utf8')
      ) as {
        iv: string;
        data: string;
        tag: string;
      };

      if (!components.iv || !components.data || !components.tag) {
        throw new Error('Invalid token structure');
      }

      const decipher = createDecipheriv(
        'aes-256-gcm',
        createHash('sha256').update(Config.JWT_SECRET).digest(),
        Buffer.from(components.iv, 'base64')
      );

      decipher.setAuthTag(Buffer.from(components.tag, 'base64'));

      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(components.data, 'base64')),
        decipher.final(),
      ]);

      const payload = JSON.parse(decrypted.toString('utf8')) as TokenPayload;

      if (payload.expiresAt < Math.floor(Date.now() / 1000)) {
        throw new Error('Token has expired');
      }

      return payload.data;
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }
}
