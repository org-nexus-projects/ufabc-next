import { z } from 'zod';

export const updateStudentBodySchema = z.object({
  graduationId: z.number().int(),
  studentId: z.number().int(),
});

export const studentComponentSchema = z.object({
  conceito: z.string().nullable(),
  disciplina: z.string(),
});

export const updateStudentResponseSchema = z.object({
  components: z.array(studentComponentSchema),
  studentId: z.number(),
});

export const getStudentResponseSchema = z.object({
  graduations: z
    .object({
      affinity: z.number().nullable(),
      ca: z.number().optional().nullable(),
      cp: z.number().optional().nullable(),
      cr: z.number().optional().nullable(),
      name: z.string(),
      shift: z.enum(['Noturno', 'Matutino', 'noturno', 'matutino', 'n', 'm']),
    })
    .array(),
  ra: z.number(),
});

export const sigaaSyncHeadersSchema = z.object({
  'session-id': z.string(),
  'view-id': z.string(),
});

export const sigaaSyncResponseSchema = z.object({
  status: z.string(),
});
