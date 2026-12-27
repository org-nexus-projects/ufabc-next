import { z } from 'zod';

const raFieldSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined
        ? 'Este campo é obrigatório'
        : 'Digite um RA válido',
  })
  .regex(/^\d+$/, {
    message: 'Insira apenas números',
  })
  .refine(
    (ra) => ra.length >= 8,
    'O campo RA deve conter pelo menos 8 dígitos.'
  );

// Combined RA and confirmation schema
export const raSchema = z
  .object({
    ra: raFieldSchema,
    confirm: z.string({
      error: (issue) =>
        issue.input === undefined
          ? 'Este campo é obrigatório'
          : 'Digite um RA válido',
    }),
  })
  .refine((data) => data.ra === data.confirm, {
    message: 'Os campos RA devem ser iguais',
    path: ['confirm'],
  });

const termsSchema = z.boolean().refine((accepted) => accepted === true, {
  message: 'Você precisa aceitar os termos de uso',
});

export const SignUpSchema = z.object({
  ra: raSchema,
  check: termsSchema,
});
