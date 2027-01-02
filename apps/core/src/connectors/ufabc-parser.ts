import { Config } from '@/config.js';
import {
  InvalidStudentSession,
  StudentNotFound,
} from '@/errors/custom-errors.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRequester, type FileDownload } from './base-requester.js';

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

export type UfabcParserComponent = {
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
  freshmanVacancies: number | null;
  veteranVacancies: number | null;
  highDemand: boolean | null;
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
    name?: string | null;
    UFCourseId: number;
    category: 'limited' | 'mandatory';
  }> | null;
  teachers: Array<{
    name: string;
    role: 'professor' | 'practice';
    isSecondary: boolean;
  }>;
};

export type ParserAuthProvider = 'sigaa' | 'matricula' | 'moodle';

export type ParserAuthCredentials = {
  sessionId: string;
  viewId?: string;
  sessKey?: string;
};

export type ParserAuthIdentity = {
  login: string | null;
  ra: string | null;
  email: string | null;
};

export type ParserAuthSession = {
  provider: ParserAuthProvider;
  identity: ParserAuthIdentity;
};

type SyncStudentParams = {
  sessionId: string;
  viewId: string;
};

export type SyncFilesParams = {
  login: string;
  sessKey: string;
  sessionId: string;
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
  email: string[];
  ras: string[];
  metadata: Record<string, unknown> | null;
  courses: StudentCourseEntry[];
};

export class UfabcParserConnector extends BaseRequester {
  constructor(context: AppContext) {
    super({ context, baseURL: Config.UFABC_PARSER_URL });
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

  async getComponentsBySeason(season: string) {
    return await this.request<UfabcParserComponent[]>('/v2/components', {
      headers: this.createHeaders(),
      query: { season },
    });
  }

  async getComponentByKey(componentKey: string) {
    const response = await this.request<UfabcParserComponent[]>(
      '/v2/components',
      {
        headers: this.createHeaders(),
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
        headers: this.createHeaders(),
        query: { season, ufClassroomCode },
      }
    );
    return response;
  }

  async syncStudent(params: SyncStudentParams) {
    const { sessionId, viewId } = params;
    const headers = this.createHeaders();
    headers.set('session-id', sessionId);
    headers.set('view-state', viewId);
    const response = await this.request<{
      message: string;
    }>('/v2/students', {
      method: 'POST',
      headers,
    });
    return response;
  }

  async getStudentCourses(identifier: string) {
    const headers = this.createHeaders();

    try {
      const response = await this.request<StudentOverview>(
        `/v2/students/${identifier}/courses`,
        { headers }
      );
      return response;
    } catch (error: any) {
      if (error.data?.code === 'UFP0015') {
        throw new StudentNotFound();
      }
      throw error;
    }
  }

  async getTeacher(login: string) {
    const headers = this.createHeaders();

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
      if (error.data?.code === 'UFP0031') {
        return null;
      }
      throw error;
    }
  }

  async sendTeachers(teachers: string[]) {
    const headers = this.createHeaders();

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

  async validateSession(
    provider: ParserAuthProvider,
    credentials: ParserAuthCredentials
  ) {
    try {
      return await this.request<ParserAuthSession>('/auth/session/validate', {
        body: { credentials, provider },
        headers: this.createHeaders(),
        method: 'POST',
      });
    } catch (error: any) {
      if (error?.data?.code === 'UFP0056') {
        throw new InvalidStudentSession();
      }
      throw error;
    }
  }

  async syncComponentFiles({ login, sessKey, sessionId }: SyncFilesParams) {
    try {
      await this.request('/v2/components/files', {
        body: {
          credentials: { sessKey, sessionId },
          login,
          provider: 'moodle',
        },
        headers: this.createHeaders(),
        method: 'POST',
      });
    } catch (error: any) {
      if (error?.data?.code === 'UFP0056') {
        throw new InvalidStudentSession();
      }
      throw error;
    }
  }

  async downloadComponentFile(
    componentKey: string,
    componentFileKey: string
  ): Promise<FileDownload> {
    const { url } = await this.request<{ url: string }>(
      `/v2/components/${componentKey}/files/${componentFileKey}/download`,
      { headers: this.createHeaders() }
    );

    return await this.download(url);
  }

  private createHeaders() {
    const headers = new Headers();
    headers.set('requester-key', Config.UFABC_PARSER_REQUESTER_KEY);
    headers.set('x-api-key', Config.UFABC_PARSER_API_KEY);
    return headers;
  }
}
