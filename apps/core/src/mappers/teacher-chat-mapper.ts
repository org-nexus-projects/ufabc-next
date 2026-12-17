import type { TeacherChatContext } from '@/connectors/ai-proxy.js';

type TeacherChatAnswer = {
  answer: string;
  context: TeacherChatContext;
  remainingToday: number;
};

export class TeacherChatMapper {
  toResponse({ answer, context, remainingToday }: TeacherChatAnswer) {
    return {
      answer,
      sources: {
        commentsCount: context.summary?.commentsCount ?? 0,
        enrollmentsCount: context.subjectStats.reduce(
          (total, stat) => total + stat.total,
          0
        ),
        hasPlan: context.plan !== null,
        subjectName: context.subjectName,
      },
      usage: { remainingToday },
    };
  }
}
