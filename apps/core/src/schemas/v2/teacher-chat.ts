import { Types } from 'mongoose';
import { z } from 'zod';

export const TEACHER_CHAT_MAX_MESSAGES = 10;
export const TEACHER_CHAT_MAX_MESSAGE_LENGTH = 500;
export const TEACHER_CHAT_MAX_ANSWER_LENGTH = 2000;

function objectId(message: string) {
  return z.string().refine((value) => Types.ObjectId.isValid(value), {
    message,
  });
}

export const teacherChatParamsSchema = z.object({
  teacherId: objectId('Invalid teacherId'),
});

const teacherChatMessageSchema = z.discriminatedUnion('role', [
  z.object({
    content: z.string().trim().min(1).max(TEACHER_CHAT_MAX_MESSAGE_LENGTH),
    role: z.literal('user'),
  }),
  z.object({
    content: z.string().trim().min(1).max(TEACHER_CHAT_MAX_ANSWER_LENGTH),
    role: z.literal('assistant'),
  }),
]);

export const teacherChatBodySchema = z.object({
  messages: z
    .array(teacherChatMessageSchema)
    .min(1)
    .max(TEACHER_CHAT_MAX_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === 'user', {
      message: 'The last message must come from the user',
    }),
  subjectId: objectId('Invalid subjectId').optional(),
});

export const teacherChatResponseSchema = z.object({
  answer: z.string(),
  sources: z.object({
    commentsCount: z.number().int(),
    enrollmentsCount: z.number().int(),
    hasPlan: z.boolean(),
    subjectName: z.string().nullable(),
  }),
  usage: z.object({
    remainingToday: z.number().int(),
  }),
});

export type TeacherChatBody = z.infer<typeof teacherChatBodySchema>;
