import { createHash } from 'node:crypto';

import type { Redis } from 'ioredis';
import { Types } from 'mongoose';
import { z } from 'zod';

import { AIProxyConnector } from '@/connectors/ai-proxy.js';
import type { TeacherChatContext } from '@/connectors/ai-proxy.js';
import { HTTP_REDIS_KEY_PREFIX } from '@/constants.js';
import {
  TeacherChatQuotaExceeded,
  TeacherChatUnavailable,
  TeacherNotFound,
} from '@/errors/custom-errors.js';
import { TeacherChatMapper } from '@/mappers/teacher-chat-mapper.js';
import { SubjectModel } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';
import { ComponentPlansRepository } from '@/repositories/component-plans-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { EnrollmentsRepository } from '@/repositories/enrollments-repository.js';
import { SummariesRepository } from '@/repositories/summaries-repository.js';
import type { TeacherChatBody } from '@/schemas/v2/teacher-chat.js';

import { BaseService } from './base-service.js';
import type { BaseServiceOptions } from './base-service.js';

const QUOTA_TTL_SECONDS = 26 * 60 * 60;
const MAX_SUBJECTS_IN_OVERVIEW = 8;
const MAX_COMPONENTS_TO_SCAN = 5;

const gradeDistributionSchema = z.array(
  z.object({
    _id: z.instanceof(Types.ObjectId).nullable(),
    count: z.number(),
    cr_professor: z.union([z.number(), z.literal('N/A')]),
    distribution: z.array(
      z.object({ conceito: z.string(), count: z.number() })
    ),
  })
);

type TeacherChatServiceOptions = BaseServiceOptions & {
  agentUrl: string;
  dailyLimit: number;
  redis: Redis;
  timeoutMs: number;
};

type TeacherChatQuestion = {
  body: TeacherChatBody;
  teacherId: string;
  userId: string;
};

export class TeacherChatService extends BaseService {
  private readonly aiConnector: AIProxyConnector;
  private readonly componentPlansRepository: ComponentPlansRepository;
  private readonly componentsRepository: ComponentsRepository;
  private readonly dailyLimit: number;
  private readonly enrollmentsRepository: EnrollmentsRepository;
  private readonly mapper = new TeacherChatMapper();
  private readonly redis: Redis;
  private readonly summariesRepository: SummariesRepository;
  private readonly timeoutMs: number;

  constructor({
    agentUrl,
    dailyLimit,
    redis,
    timeoutMs,
    ...options
  }: TeacherChatServiceOptions) {
    super(options);
    const { globalTraceId } = this;
    this.aiConnector = new AIProxyConnector(
      agentUrl,
      'teacher-chat',
      globalTraceId
    );
    this.componentPlansRepository = new ComponentPlansRepository({
      globalTraceId,
    });
    this.componentsRepository = new ComponentsRepository({ globalTraceId });
    this.enrollmentsRepository = new EnrollmentsRepository({ globalTraceId });
    this.summariesRepository = new SummariesRepository({ globalTraceId });
    this.dailyLimit = dailyLimit;
    this.redis = redis;
    this.timeoutMs = timeoutMs;
  }

  async answer({ body, teacherId, userId }: TeacherChatQuestion) {
    const quotaKey = `${HTTP_REDIS_KEY_PREFIX}:chat-quota:${userId}:${this.todayInSaoPaulo()}`;
    const used = await this.redis.incr(quotaKey);
    if (used === 1) {
      await this.redis.expire(quotaKey, QUOTA_TTL_SECONDS);
    }
    if (used > this.dailyLimit) {
      throw new TeacherChatQuotaExceeded(this.dailyLimit);
    }

    const startedAt = performance.now();
    const user = createHash('sha256').update(userId).digest('hex').slice(0, 16);

    try {
      const context = await this.buildContext(teacherId, body.subjectId);
      const answer = await this.aiConnector.teacherChat({
        context,
        history: body.history,
        question: body.question,
        timeoutMs: this.timeoutMs,
      });

      this.logger.info(
        {
          chat: {
            hasPlan: context.plan !== null,
            hasSubject: body.subjectId !== undefined,
            latencyMs: Math.round(performance.now() - startedAt),
            historyTurns: body.history.length,
            teacherId,
            user,
          },
        },
        'teacher_chat_answered'
      );

      return this.mapper.toResponse({
        answer,
        context,
        remainingToday: Math.max(this.dailyLimit - used, 0),
      });
    } catch (error) {
      await this.redis.decr(quotaKey);

      if (error instanceof TeacherChatUnavailable) {
        this.logger.error(
          {
            chat: {
              latencyMs: Math.round(performance.now() - startedAt),
              teacherId,
              user,
            },
          },
          'teacher_chat_failed'
        );
      }
      throw error;
    }
  }

  private async buildContext(
    teacherId: string,
    subjectId?: string
  ): Promise<TeacherChatContext> {
    const teacherObjectId = new Types.ObjectId(teacherId);
    const subjectObjectId =
      subjectId === undefined ? null : new Types.ObjectId(subjectId);

    const teacher = await TeacherModel.findById(teacherObjectId)
      .select('name')
      .lean<{ name: string } | null>();

    if (!teacher) {
      throw new TeacherNotFound(teacherId);
    }

    const [summary, distribution, plan] = await Promise.all([
      this.summariesRepository.findLatestActiveContentByTeacher(teacherId),
      this.enrollmentsRepository
        .gradeDistributionByTeacher(teacherObjectId)
        .then((stats) => gradeDistributionSchema.parse(stats)),
      subjectObjectId === null
        ? Promise.resolve(null)
        : this.findLatestPlan(teacherObjectId, subjectObjectId),
    ]);

    const scopedStats = distribution
      .filter(
        (stat) =>
          subjectObjectId === null || stat._id?.equals(subjectObjectId) === true
      )
      .toSorted((a, b) => b.count - a.count)
      .slice(0, subjectObjectId === null ? MAX_SUBJECTS_IN_OVERVIEW : 1);

    const subjectIds = scopedStats.flatMap((stat) =>
      stat._id === null ? [] : [stat._id]
    );
    if (subjectObjectId !== null) {
      subjectIds.push(subjectObjectId);
    }

    const subjects = await SubjectModel.find({ _id: { $in: subjectIds } })
      .select('name')
      .lean<Array<{ _id: Types.ObjectId; name: string }>>();
    const subjectNames = new Map(
      subjects.map((subject) => [String(subject._id), subject.name])
    );

    return {
      plan,
      subjectName:
        subjectObjectId === null
          ? null
          : (subjectNames.get(String(subjectObjectId)) ?? null),
      subjectStats: scopedStats.map((stat) => ({
        crProfessor:
          typeof stat.cr_professor === 'number'
            ? Number(stat.cr_professor.toFixed(2))
            : null,
        grades: stat.distribution.map(({ conceito, count }) => ({
          count,
          grade: conceito,
        })),
        name: subjectNames.get(String(stat._id)) ?? 'Disciplina desconhecida',
        total: stat.count,
      })),
      summary: summary
        ? {
            commentsCount: summary.commentsCount,
            didacticQuality: summary.didacticQuality ?? null,
            takesAttendance: summary.takesAttendance ?? null,
            text: summary.summary,
            usesMoodle: summary.usesMoodle ?? null,
            usesSigaa: summary.usesSigaa ?? null,
          }
        : null,
      teacherName: teacher.name,
    };
  }

  private async findLatestPlan(
    teacherId: Types.ObjectId,
    subjectId: Types.ObjectId
  ): Promise<TeacherChatContext['plan']> {
    const components =
      await this.componentsRepository.findRecentByTeacherAndSubject(
        teacherId,
        subjectId,
        MAX_COMPONENTS_TO_SCAN
      );

    const plans = await Promise.all(
      components.map((component) =>
        this.componentPlansRepository.findLatestByComponent(
          String(component._id)
        )
      )
    );

    const index = plans.findIndex((candidate) => candidate?.planning != null);
    const planning = plans[index]?.planning;
    const component = components[index];

    if (!planning || !component) {
      return null;
    }

    return {
      assessment: planning.assessment,
      methodology: planning.methodology,
      objectives: planning.objectives,
      schedule: plans[index]?.schedule ?? [],
      season: component.season,
      syllabus: planning.syllabus,
    };
  }

  private todayInSaoPaulo() {
    return new Intl.DateTimeFormat('en-CA', {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
    }).format(new Date());
  }
}
