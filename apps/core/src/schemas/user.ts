import type { FastifySchema } from 'fastify';
import { z } from 'zod';

const tags = ['User'];

export const deactivateUserSchema = {
  tags,
  response: {
    200: z.object({
      message: z.string().meta({
        description: 'Mensagem de despedida',
        example: 'Foi bom te ter aqui =)',
      }),
    }),
    404: z.object({
      message: z.string(),
    }),
  },
} satisfies FastifySchema;

export const resendEmailSchema = {
  tags,
  response: {
    200: z.object({
      message: z.string().meta({ example: 'E-mail enviado' }),
    }),
  },
} satisfies FastifySchema;

export const createGoogleLinkSchema = {
  tags,
  response: {
    200: z.object({
      linkToken: z.string().meta({
        description:
          'Token temporário usado em /login/google para associar uma conta do Google',
      }),
    }),
  },
} satisfies FastifySchema;

export const confirmationTokenSchema = z.object({
  email: z.string().email(),
});

export const confirmUserSchema = {
  body: z.object({
    token: z.string(),
  }),
  response: {
    200: z.object({
      token: z.string(),
    }),
  },
} satisfies FastifySchema;
