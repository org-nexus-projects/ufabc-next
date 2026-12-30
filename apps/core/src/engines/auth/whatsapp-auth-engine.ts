import { createDecipheriv, createHash } from 'node:crypto';

import { Config } from '@/config.js';
import {
  InvalidWhatsappToken,
  UnexpectedError,
} from '@/errors/custom-errors.js';

import { AuthEngine } from './auth-engine.js';

type WhatsappTokenPayload = {
  data: string;
  expiresAt?: number;
};

type WhatsappTokenComponents = {
  data: string;
  iv: string;
  tag: string;
};

export type WhatsappAuthIdentity = {
  email: string;
  ra: string;
};

export class WhatsappAuthEngine extends AuthEngine {
  readToken(token: string): WhatsappAuthIdentity {
    const secret = Config.WHATSAPP_AUTH_SECRET;

    if (secret === undefined || secret.length === 0) {
      throw new UnexpectedError();
    }

    try {
      const components = JSON.parse(
        Buffer.from(token, 'base64').toString('utf8')
      ) as WhatsappTokenComponents;
      const key = createHash('sha256').update(secret).digest();
      const decipher = createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(components.iv, 'base64')
      );

      decipher.setAuthTag(Buffer.from(components.tag, 'base64'));

      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(components.data, 'base64')),
        decipher.final(),
      ]);
      const payload = JSON.parse(
        decrypted.toString('utf8')
      ) as WhatsappTokenPayload;

      if (
        payload.expiresAt !== undefined &&
        payload.expiresAt < Math.floor(Date.now() / 1000)
      ) {
        throw new InvalidWhatsappToken();
      }

      const separatorIndex = payload.data.indexOf('+');

      if (separatorIndex === -1) {
        throw new InvalidWhatsappToken();
      }

      const ra = payload.data.slice(0, separatorIndex);
      const email = payload.data.slice(separatorIndex + 1);

      if (ra.length === 0 || email.length === 0) {
        throw new InvalidWhatsappToken();
      }

      return { email, ra };
    } catch (error) {
      if (error instanceof InvalidWhatsappToken) {
        throw error;
      }

      throw new InvalidWhatsappToken();
    }
  }
}
