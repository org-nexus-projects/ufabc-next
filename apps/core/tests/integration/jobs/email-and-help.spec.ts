import { randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { buildApp } from '@/app.js';
import { UserModel } from '@/models/User.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';

const mocks = vi.hoisted(() => ({
  createPage: vi.fn(),
  sendTemplate: vi.fn(),
  uploadImage: vi.fn(),
}));

vi.mock('@/connectors/email-connector.js', () => ({
  EmailConnector: class {
    sendTemplate = mocks.sendTemplate;
  },
}));
vi.mock('@/connectors/notion-connector.js', () => ({
  NotionConnector: class {
    createPage = mocks.createPage;
    uploadImage = mocks.uploadImage;
  },
}));

const HELP_FIELDS = {
  email: 'aluna@aluno.ufabc.edu.br',
  problemDescription: 'A página de matrícula não abre',
  problemTitle: 'Página não abre',
  ra: '11201999999',
};

let stack: TestStack;
let app: FastifyInstance;

async function sendHelpForm(
  fields: Record<string, string>,
  image?: Blob,
  url = '/help/form'
) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.append(name, value);
  }
  if (image) {
    formData.append('image', image, 'erro.png');
  }

  const request = new Request('http://localhost', {
    body: formData,
    method: 'POST',
  });

  return await app.inject({
    headers: { 'content-type': request.headers.get('content-type') ?? '' },
    method: 'POST',
    payload: Buffer.from(await request.arrayBuffer()),
    url,
  });
}

describe('Email and help jobs', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  beforeEach(() => {
    mocks.createPage.mockResolvedValue('page-id');
    mocks.uploadImage.mockResolvedValue('image-id');
  });

  it('sends the recovery email', async () => {
    const email = `${randomUUID()}@aluno.ufabc.edu.br`;
    const user = await UserModel.create({
      confirmed: true,
      email,
      ra: 11_201_999_999,
    });

    const response = await app.inject({
      method: 'POST',
      payload: { ra: '11201999999' },
      url: '/v2/users/recover',
    });

    expect(response.statusCode).toBe(202);
    await vi.waitFor(() => {
      expect(mocks.sendTemplate).toHaveBeenCalled();
    });

    const sentEmail = mocks.sendTemplate.mock.calls[0]?.[0];
    expect(sentEmail.recipient).toBe(email);
    expect(sentEmail.template).toBe('Recover');

    const recoveryUrl = new URL(sentEmail.data.recovery_google);
    expect(recoveryUrl.origin + recoveryUrl.pathname).toBe(
      'https://api.v2.ufabcnext.com/login/google'
    );
    expect(recoveryUrl.href).not.toContain(user._id.toString());

    const linkToken = recoveryUrl.searchParams.get('linkToken') ?? '';
    expect(new AccountTokenDomain().readGoogleLinkUserId(linkToken)).toBe(
      user._id.toString()
    );
  });

  it('sends a confirmation link the portal can confirm', async () => {
    const email = `${randomUUID()}@aluno.ufabc.edu.br`;
    const user = await UserModel.create({ email, ra: 11_201_999_998 });
    const token = app.jwt.sign({ _id: user._id });

    const response = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'POST',
      url: '/v2/users/me/confirmation-email',
    });

    expect(response.statusCode).toBe(200);
    await vi.waitFor(() => {
      expect(mocks.sendTemplate).toHaveBeenCalled();
    });

    const sentEmail = mocks.sendTemplate.mock.calls[0]?.[0];
    expect(sentEmail.recipient).toBe(email);
    expect(sentEmail.template).toBe('Confirmation');

    const confirmationToken = sentEmail.data.url.split('token=')[1];
    expect(app.verifyToken(confirmationToken)).toBe(JSON.stringify({ email }));
  });

  it('registers the help request with its image', async () => {
    const response = await sendHelpForm(
      HELP_FIELDS,
      new Blob(['PNG'], { type: 'image/png' })
    );

    expect(response.statusCode).toBe(201);
    await vi.waitFor(() => {
      expect(mocks.createPage).toHaveBeenCalledWith(
        expect.objectContaining({
          Email: { email: HELP_FIELDS.email },
          Imagem: {
            files: [
              {
                file_upload: { id: 'image-id' },
                name: 'erro.png',
                type: 'file_upload',
              },
            ],
          },
          card_title: {
            title: [{ text: { content: HELP_FIELDS.problemTitle } }],
          },
        })
      );
    });
    expect(mocks.uploadImage).toHaveBeenCalledWith({
      content: Buffer.from('PNG'),
      filename: 'erro.png',
      mimeType: 'image/png',
    });
  });

  it('rejects a help form without a title', async () => {
    const { problemTitle: _problemTitle, ...fields } = HELP_FIELDS;

    const response = await sendHelpForm(fields);

    expect(response.statusCode).toBe(400);
  });

  it('rejects a help request that is not multipart', async () => {
    const response = await app.inject({
      method: 'POST',
      payload: HELP_FIELDS,
      url: '/help/form',
    });

    expect(response.statusCode).toBe(400);
  });

  it('registers the help request through v2', async () => {
    mocks.createPage.mockClear();
    mocks.uploadImage.mockClear();

    const response = await sendHelpForm(
      HELP_FIELDS,
      new Blob(['PNG'], { type: 'image/png' }),
      '/v2/help/requests'
    );

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ success: true });
    await vi.waitFor(() => {
      expect(mocks.createPage).toHaveBeenCalledWith(
        expect.objectContaining({
          Email: { email: HELP_FIELDS.email },
        })
      );
    });
    expect(mocks.uploadImage).toHaveBeenCalledWith({
      content: Buffer.from('PNG'),
      filename: 'erro.png',
      mimeType: 'image/png',
    });
  });

  it('rejects an invalid v2 help form with a translated error', async () => {
    const { problemTitle: _problemTitle, ...fields } = HELP_FIELDS;

    const response = await sendHelpForm(
      fields,
      undefined,
      '/v2/help/requests'
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      code: 'NEX0036',
      statusCode: 400,
      translatedDescription:
        'Formulário inválido. Confira os campos e a imagem.',
    });
  });
});
