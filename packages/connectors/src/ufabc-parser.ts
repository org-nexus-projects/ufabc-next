import { UfabcParserError } from './errors/ufabc-parser.ts';
import { BaseRequester } from './base-requester.ts';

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

type SyncStudentParams = {
  sessionId: string;
  viewId: string;
  requesterKey: string;
};

export type UFSeasonComponents = {
  UFComponentId: number;
  UFComponentCode: string;
  name: string;
  campus: 'sbc' | 'sa';
  turma: string;
  turno: 'diurno' | 'noturno';
  credits: number;
  vacancies: number;
  courses: Array<{
    name: string;
    UFCourseId: number;
    category: 'limited' | 'mandatory';
  }>;
  hours: unknown;
};

export class UfabcParserConnector extends BaseRequester {
  private readonly requesterKey: string;

  constructor({
    baseURL,
    traceId,
    requesterKey,
  }: {
    baseURL: string;
    traceId?: string;
    requesterKey: string;
  }) {
    super({ baseURL, component: 'ufabc-parser', globalTraceId: traceId });
    this.requesterKey = requesterKey;
  }

  async getEnrollments(kind: string, season: string) {
    const enrollments = await this.request<UFProcessorEnrollment>(
      '/enrollments',
      {
        query: {
          granted: true,
          kind,
          season,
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

  async syncStudent(params: SyncStudentParams) {
    const { sessionId, viewId, requesterKey } = params;
    const headers = new Headers();
    headers.set('session-id', sessionId);
    headers.set('view-state', viewId);
    headers.set('requester-key', requesterKey);
    const response = await this.request<{
      message: string;
    }>('/v2/students', {
      headers,
      method: 'POST',
    });
    return response;
  }

  async getTeacher(login: string) {
    const headers = new Headers();
    headers.set('requester-key', this.requesterKey);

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
    headers.set('requester-key', this.requesterKey);

    try {
      await this.request(`/v2/teachers/routines/configure/manual`, {
        body: teachers,
        headers,
        method: 'POST',
      });
    } catch (error: any) {
      throw error;
    }
  }
}
