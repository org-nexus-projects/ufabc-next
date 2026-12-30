import { createCipheriv, createHash, randomBytes } from 'node:crypto';

import { fastify } from 'fastify';
import { Types } from 'mongoose';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { Config } from '@/config.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import configPlugin from '@/plugins/external/config.js';
import jwtAuthPlugin from '@/plugins/external/jwt.js';
import { WhatsappAuthService } from '@/services/whatsapp-auth-service.js';
import { AppContext } from '@/utils/context.js';
import {
  ComponentNotFound,
  InvalidWhatsappToken,
} from '@/errors/custom-errors.js';

function createWhatsappToken(data: string, expiresAt?: number) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    'aes-256-gcm',
    createHash('sha256')
      .update(Config.WHATSAPP_AUTH_SECRET ?? '')
      .digest(),
    iv
  );
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify({ data, expiresAt }), 'utf8'),
    cipher.final(),
  ]);

  return Buffer.from(
    JSON.stringify({
      data: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
    })
  ).toString('base64');
}

describe('WhatsappAuthService', () => {
  let app: ReturnType<typeof fastify>;

  beforeAll(async () => {
    app = fastify();
    await app.register(configPlugin);
    await app.register(jwtAuthPlugin);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const user = {
    _id: new Types.ObjectId(),
    confirmed: true,
    email: 'aluno.teste@aluno.ufabc.edu.br',
    permissions: [],
    ra: 11202332364,
  };

  it('exchanges a valid token for a web session', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByEmail').mockResolvedValue(
      user as never
    );
    vi.spyOn(
      ComponentsRepository.prototype,
      'findLeanByClassroomCode'
    ).mockResolvedValue({ _id: new Types.ObjectId() } as never);

    const service = new WhatsappAuthService(new AppContext(), app.jwt);
    const result = await service.exchangeToken({
      component: 'COMP-1',
      token: createWhatsappToken(`${user.ra}+${user.email}`),
    });
    const claims = app.jwt.verify<Record<string, unknown>>(result.token);

    expect(claims).toMatchObject({
      email: user.email,
      ra: user.ra,
    });
  });

  it('rejects an expired or tampered token', async () => {
    const service = new WhatsappAuthService(new AppContext(), app.jwt);

    await expect(
      service.exchangeToken({
        component: 'COMP-1',
        token: createWhatsappToken(`${user.ra}+${user.email}`, 1),
      })
    ).rejects.toBeInstanceOf(InvalidWhatsappToken);
    await expect(
      service.exchangeToken({ component: 'COMP-1', token: 'tampered' })
    ).rejects.toBeInstanceOf(InvalidWhatsappToken);
  });

  it('rejects a user whose RA does not match the token', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByEmail').mockResolvedValue({
      ...user,
      ra: 999,
    } as never);

    const service = new WhatsappAuthService(new AppContext(), app.jwt);

    await expect(
      service.exchangeToken({
        component: 'COMP-1',
        token: createWhatsappToken(`${user.ra}+${user.email}`),
      })
    ).rejects.toBeInstanceOf(InvalidWhatsappToken);
  });

  it('throws a custom not-found error when the component is missing', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByEmail').mockResolvedValue(
      user as never
    );
    vi.spyOn(
      ComponentsRepository.prototype,
      'findLeanByClassroomCode'
    ).mockResolvedValue(null);

    const service = new WhatsappAuthService(new AppContext(), app.jwt);

    await expect(
      service.exchangeToken({
        component: 'MISSING',
        token: createWhatsappToken(`${user.ra}+${user.email}`),
      })
    ).rejects.toBeInstanceOf(ComponentNotFound);
  });
});
