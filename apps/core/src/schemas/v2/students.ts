import { z } from 'zod';

export const updateStudentBodySchema = z.object({
  graduationId: z.number(),
  login: z.string(),
  studentId: z.number(),
});

export const studentComponentSchema = z.object({
  disciplina: z.string(),
  conceito: z.string().nullable(),
});

export const updateStudentResponseSchema = z.object({
  studentId: z.number(),
  components: z.array(studentComponentSchema),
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
