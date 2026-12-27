import { FetchError } from 'ofetch';
import type { FetchOptions } from 'ofetch';
import { z } from 'zod';

import { Config } from '@/config.js';
import { StudentNotFound } from '@/errors/custom-errors.js';
import {
  UFABC_PARSER_ERROR_CODES,
  UfabcParserError,
} from '@/errors/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester } from './base-requester.js';

type ComponentId = number;
type StudentIds = number;
export type UFProcessorEnrolled = Record<ComponentId, StudentIds[]>;

type StudentRA = string;
type StudentComponent = {
  code: string;
  name: string | null;
  shift: 'morning' | 'night';
  class: string;
  campus: 'sa' | 'sbc';
  original: string;
  errors: string[];
};
type UFProcessorEnrollment = Record<StudentRA, StudentComponent[]>;

type UfabcParserComponent = {
  componentKey: string;
  subjectKey: string;
  name: string;
  credits: number;
  ufComponentId: number;
  alternateUfabcComponentId: number | null;
  ufComponentCode: string;
  campus: 'sbc' | 'sa';
  shift: 'morning' | 'night';
  vacancies: number;
  componentClass: string;
  season: string;
  ufClassroomCode: string;
  tpi: {
    theory: number;
    practice: number;
    individual: number;
  };
  timetable: Array<{
    dayOfTheWeek: string;
    startTime: string;
    endTime: string;
    periodicity: string;
    classroomCode: string | null;
    scheduleType: string | null;
    frequency: string | null;
    unparsed: string | null;
  }>;
  courses: Array<{
    UFCourseId: number;
    category: 'limited' | 'mandatory';
  }> | null;
  teachers: Array<{
    name: string;
    role: 'professor' | 'practice';
    isSecondary: boolean;
  }>;
};

type SyncStudentParams = {
  sessionId: string;
  viewId: string;
  requesterKey: string;
};

export type StudentIdentity = {
  studentKey: string;
  login: string;
  email: string[];
  metadata: Record<string, unknown> | null;
};

export type StudentCourseEntry = {
  studentCourseKey: string;
  studentHistoryKey: string | null;
  course: string | null;
  campus: string | null;
  shift: string | null;
  modality: string | null;
  entryPeriod: string | null;
  curriculumKey: string | null;
  season: string | null;
};

export type StudentOverview = {
  studentKey: string;
  login: string;
  ras: string[];
  metadata: Record<string, unknown> | null;
  courses: StudentCourseEntry[];
};

export type SignupStudent = {
  studentKey: string;
  login: string;
  email: string[];
  metadata: Record<string, unknown> | null;
  ras: string[];
  courses: StudentCourseEntry[];
};

const parserErrorBodySchema = z.object({
  code: z.string(),
  title: z.string().optional(),
});

export class UfabcParserConnector extends BaseRequester {
  constructor(context: AppContext) {
    super({ context, baseURL: Config.UFABC_PARSER_URL });
  }

  protected override async request<T = unknown>(
    url: string,
    options?: FetchOptions
  ) {
    try {
      return await super.request<T>(url, options);
    } catch (error) {
      if (!(error instanceof FetchError)) {
        throw error;
      }

      const body = parserErrorBodySchema.safeParse(error.data);

      throw new UfabcParserError({
        cause: error,
        parserCode: body.data?.code ?? null,
        parserStatus: error.status ?? null,
        parserTitle: body.data?.title ?? null,
      });
    }
  }

  async getEnrollments(kind: string, season: string) {
    const enrollments = await this.request<UFProcessorEnrollment>(
      '/enrollments',
      {
        query: {
          kind,
          season,
          granted: true,
        },
      }
    );
    return enrollments;
  }

  async getEnrolled(componentId?: number) {
    const response = await this.request<UFProcessorEnrolled>(
      '/v2/components/enrolled',
      {
        query: {
          componentId,
        },
      }
    );
    return response;
  }

  async getComponentByKey(componentKey: string) {
    const response = await this.request<UfabcParserComponent[]>(
      '/v2/components',
      {
        query: {
          componentKey,
        },
      }
    );
    return response;
  }

  async getComponentByClassroomCode(season: string, ufClassroomCode: string) {
    const response = await this.request<UfabcParserComponent[]>(
      '/v2/components',
      {
        query: { season, ufClassroomCode },
      }
    );
    return response;
  }

  async syncStudent(params: SyncStudentParams) {
    const { sessionId, viewId, requesterKey } = params;
    const headers = new Headers();
    headers.set('session-id', sessionId);
    headers.set('view-state', viewId);
    headers.set('requester-key', requesterKey);
    const response = await this.request<{
      message: string;
    }>('/v2/students', {
      method: 'POST',
      headers,
    });
    return response;
  }

  async getStudentIdentity(ra: string) {
    const headers = new Headers();
    headers.set('requester-key', Config.UFABC_PARSER_REQUESTER_KEY);

    try {
      const response = await this.request<StudentIdentity>(
        `/v2/students/${ra}`,
        {
          headers,
          query: {
            simplified: true,
          },
        }
      );
      return response;
    } catch (error) {
      throw this.translateStudentLookupError(error);
    }
  }

  async getStudentCourses(identifier: string) {
    const headers = new Headers();
    headers.set('requester-key', Config.UFABC_PARSER_REQUESTER_KEY);

    try {
      const response = await this.request<StudentOverview>(
        `/v2/students/${identifier}/courses`,
        { headers }
      );
      return response;
    } catch (error) {
      throw this.translateStudentLookupError(error);
    }
  }

  async getSignupStudent(ra: string): Promise<SignupStudent> {
    const identity = await this.getStudentIdentity(ra);

    const overview = await this.getStudentCourses(ra).catch(
      (error: unknown) => {
        if (error instanceof StudentNotFound) {
          return null;
        }
        throw error;
      }
    );

    return {
      courses: overview?.courses ?? [],
      email: identity.email,
      login: overview?.login ?? identity.login,
      metadata: overview?.metadata ?? identity.metadata,
      ras: overview?.ras ?? [ra],
      studentKey: overview?.studentKey ?? identity.studentKey,
    };
  }

  private translateStudentLookupError(error: unknown) {
    if (
      error instanceof UfabcParserError &&
      error.parserCode === UFABC_PARSER_ERROR_CODES.STUDENT_NOT_FOUND
    ) {
      return new StudentNotFound();
    }
    return error;
  }

  async getTeacher(login: string) {
    const headers = new Headers();
    headers.set('requester-key', Config.UFABC_PARSER_REQUESTER_KEY);

    try {
      const response = await this.request<{
        teacherKey: string;
        name: string;
        aliases: string[];
        email: string[];
        room: string | null;
        metadata: Record<string, unknown>;
      }>(`/v2/teachers/login/${login}`, {
        headers,
      });
      return response;
    } catch (error) {
      if (
        error instanceof UfabcParserError &&
        error.parserCode === UFABC_PARSER_ERROR_CODES.TEACHER_NOT_FOUND
      ) {
        return null;
      }
      throw error;
    }
  }

  async sendTeachers(teachers: string[]) {
    const headers = new Headers();
    headers.set('requester-key', Config.UFABC_PARSER_REQUESTER_KEY);

    try {
      await this.request(`/v2/teachers/routines/configure/manual`, {
        headers,
        method: 'POST',
        body: teachers,
      });
    } catch (error: any) {
      throw error;
    }
  }
}
