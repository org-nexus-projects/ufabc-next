import type { FastifySchema } from 'fastify';
import { z } from 'zod';

const tags = ['Students'];

const updatedStudentSchema = z.object({
  ra: z.number().nullable(),
  studentId: z.number().nullish(),
  graduations: z.any().array(),
});

export type UpdatedStudent = z.infer<typeof updatedStudentSchema>;

export const updateStudentSchema = {
  tags,
  body: z.object({
    studentId: z.number().int().optional(),
    graduationId: z.number().int().optional(),
  }),
  response: {
    200: updatedStudentSchema,
  },
} satisfies FastifySchema;
