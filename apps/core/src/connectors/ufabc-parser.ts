import { UfabcParserError } from '@/errors/ufabc-parser.js';
import type { Config } from '@/plugins/external/config.js';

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

// GET /v2/students/{identifier}?simplified=true response.
// Frozen legacy contract: ufabc-next still reads the institutional e-mails
// from it because /courses does not return them. See
// docs/migracao-endpoints-legado.html in ufabc-parser.
export type StudentIdentity = {
  studentKey: string;
  login: string;
  email: string[];
  metadata: Record<string, unknown> | null;
};

// GET /v2/students/{identifier}/courses response (one item per vínculo).
export type StudentVinculo = {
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
  courses: StudentVinculo[];
};

export type SignupStudent = {
  studentKey: string;
  login: string;
  email: string[];
  metadata: Record<string, unknown> | null;
  ras: string[];
  courses: StudentVinculo[];
};

export class UfabcParserConnector extends BaseRequester {
  constructor(
    config: Pick<Config, 'UFABC_PARSER_URL'>,
    globalTraceId?: string
  ) {
    super(config.UFABC_PARSER_URL, globalTraceId);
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

  // Identity only: the e-mails are not part of /courses, so the signup still
  // depends on this frozen route. The caller must not use anything else from
  // the payload — use getStudentCourses for the vínculos.
  async getStudentIdentity(ra: string) {
    const headers = new Headers();
    headers.set('requester-key', process.env.UFABC_PARSER_REQUESTER_KEY!);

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
    } catch (error: any) {
      throw this.mapStudentLookupError(error);
    }
  }

  async getStudentCourses(identifier: string) {
    const headers = new Headers();
    headers.set('requester-key', process.env.UFABC_PARSER_REQUESTER_KEY!);

    try {
      const response = await this.request<StudentOverview>(
        `/v2/students/${identifier}/courses`,
        { headers }
      );
      return response;
    } catch (error: any) {
      throw this.mapStudentLookupError(error);
    }
  }

  // One student lookup for the signup: /courses is the source of the vínculos
  // and the login, and the identity route is kept for the e-mails. The identity
  // call must run first: it creates the student from SIGAA when the RA is not
  // in the database yet, which is what makes /courses resolvable afterwards.
  async getSignupStudent(ra: string): Promise<SignupStudent> {
    const identity = await this.getStudentIdentity(ra);

    const overview = await this.getStudentCourses(ra).catch((error: unknown) => {
      // A student created on the fly has no vínculo until the first harvest.
      const isMissingStudent =
        error instanceof UfabcParserError && error.code === 'UFP0015';
      if (isMissingStudent) {
        return null;
      }
      throw error;
    });

    return {
      courses: overview?.courses ?? [],
      email: identity.email,
      login: overview?.login ?? identity.login,
      metadata: overview?.metadata ?? identity.metadata,
      ras: overview?.ras ?? [ra],
      studentKey: overview?.studentKey ?? identity.studentKey,
    };
  }

  private mapStudentLookupError(error: any) {
    if (error.status === 404) {
      return new UfabcParserError({
        status: 404,
        code: 'UFP0015',
        title: 'Student not found',
        description: 'O RA digitado não existe.',
      });
    }
    if (error.status === 403) {
      return new UfabcParserError({
        status: 403,
        code: 'UFP0031',
        title: 'Teacher contract',
        description: 'O aluno não pode ter contrato com a UFABC.',
      });
    }
    return error;
  }

  async getTeacher(login: string) {
    const headers = new Headers();
    headers.set('requester-key', process.env.UFABC_PARSER_REQUESTER_KEY!);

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
    } catch (error: any) {
      if (error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async sendTeachers(teachers: string[]) {
    const headers = new Headers();
    headers.set('requester-key', process.env.UFABC_PARSER_REQUESTER_KEY!);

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
