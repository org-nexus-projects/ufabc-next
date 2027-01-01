import { BaseRequester } from './base-requester.ts';
import type {
  CoefficientDistributionData,
  CoefficientDistributionType,
  Comment,
  Component,
  ComponentKick,
  ComponentRequests,
  CourseName,
  Enrollment,
  GetCommentResponse,
  HelpFormResult,
  HistoriesGraduations,
  MatriculaStudent,
  QuadInformation,
  ReactionKind,
  SearchComponentItem,
  SearchCourseItem,
  SearchSubject,
  SearchTeacher,
  StatsClasses,
  StatsCourses,
  StatsOverview,
  StatsSubjects,
  StatsUsage,
  SubjectInfo,
  TeacherReview,
  UpdatedStudent,
  SignUpResponse,
  User,
  UserConfirmResponse,
  WhatsappTokenResponse,
} from './schemas/next-api.ts';
import type { UfabcParserComponent } from './schemas/ufabc-parser.ts';

export type NextApiConnectorOptions = {
  baseURL: string;
  globalTraceId?: string;
  defaultHeaders?: Record<string, string>;
  validateResponses?: boolean;
  getAuthToken?: () => Promise<string | null> | string | null;
};

export class NextApiConnector extends BaseRequester {
  constructor(options: NextApiConnectorOptions) {
    super({ ...options, component: 'next-api' });
  }

  async createSession(
    provider: 'sigaa' | 'matricula' | 'moodle',
    credentials: { sessionId: string; viewId?: string; sessKey?: string }
  ) {
    return await this.request<{ token: string }>('/v2/auth/session', {
      body: { credentials, provider },
      method: 'POST',
    });
  }

  async signUp(ra: string) {
    return await this.request<SignUpResponse>('/v2/users/sign-up', {
      body: { ra },
      method: 'POST',
    });
  }

  async confirmSignup(token: string) {
    return await this.request<UserConfirmResponse>(
      '/v2/users/me/confirmation',
      {
        body: { token },
        method: 'POST',
      }
    );
  }

  async resendEmail() {
    return await this.request('/v2/users/me/confirmation-email', {
      method: 'POST',
    });
  }

  async recovery(ra: string) {
    return await this.request('/v2/users/recover', {
      body: { ra },
      method: 'POST',
    });
  }

  async deleteUser() {
    return await this.request('/v2/users/me', { method: 'DELETE' });
  }

  async getUserInfo() {
    return await this.request<User>('/v2/users/me');
  }

  async getWhatsappToken(token: string, component?: string | string[]) {
    return await this.request<WhatsappTokenResponse>(
      '/v2/auth/whatsapp-token',
      {
        body: { component, token },
        method: 'POST',
      }
    );
  }

  async getComments(teacherId: string, subjectId: string, pageParam = 0) {
    const query: Record<string, string | number> = {
      limit: 10,
      page: pageParam,
      teacherId,
    };
    if (subjectId) {
      query.subjectId = subjectId;
    }

    return await this.request<GetCommentResponse>('/v2/comments', { query });
  }

  async getUserComment(enrollmentId: string) {
    return await this.request<Comment>(`/comments/enrollment/${enrollmentId}`);
  }

  async createComment(data: {
    comment: string;
    enrollment: string;
    type: string;
  }) {
    return await this.request<Comment>('/v2/comments', {
      body: data,
      method: 'POST',
    });
  }

  async updateComment(id: string, comment: string) {
    return await this.request<Comment>(`/v2/comments/${id}`, {
      body: { comment },
      method: 'PATCH',
    });
  }

  async createReaction(commentId: string, kind: ReactionKind) {
    return await this.request(`/v2/comments/${commentId}/reactions`, {
      body: { kind },
      method: 'POST',
    });
  }

  async deleteReaction(commentId: string, kind: ReactionKind) {
    return await this.request(`/v2/comments/${commentId}/reactions/${kind}`, {
      method: 'DELETE',
    });
  }

  async listEnrollments() {
    return await this.request<Enrollment[]>('/v2/enrollments');
  }

  async getEnrollment(id: string) {
    return await this.request<Enrollment>(`/v2/enrollments/${id}`);
  }

  async getEnrollmentsWithWhatsapp(params?: { season?: string }) {
    return await this.request<Enrollment[]>('/v2/enrollments/components', {
      query: params,
    });
  }

  async getStudent() {
    return await this.request<MatriculaStudent>('/v2/students');
  }

  async syncMatriculaStudent(data: {
    studentId?: number;
    graduationId?: number;
  }) {
    return await this.request<UpdatedStudent>('/v2/students', {
      body: data,
      method: 'PUT',
    });
  }

  async syncSigaaStudent(sessionId: string, viewId: string) {
    return await this.request('/v2/students/sigaa', {
      headers: { 'session-id': sessionId, 'view-id': viewId },
      method: 'POST',
    });
  }

  async searchComponents(season?: string) {
    const query: Record<string, string> = {};
    if (season != undefined) {
      query.season = season;
    }
    return await this.request<SearchComponentItem[]>('/v2/components', {
      query,
    });
  }

  async getComponentOffers() {
    return await this.request<UfabcParserComponent[]>('/v2/components/offers');
  }

  async getComponents() {
    return await this.request<Component[]>('/v2/student/components');
  }

  async getComponentRequests() {
    return await this.request<ComponentRequests[]>('/v2/students/components');
  }

  async getComponentKicks(
    componentId: string,
    params?: { sort?: string; season?: string; studentId?: number }
  ) {
    return await this.request<ComponentKick[]>(
      `/v2/student/components/${componentId}/kicks`,
      {
        query: params,
      }
    );
  }

  async triggerComponentArchiveProcessing(sessionId: string, sessKey: string) {
    return await this.request('/v2/components/archives', {
      headers: { 'sess-key': sessKey, 'session-id': sessionId },
      method: 'POST',
    });
  }

  async searchTeachers(q: string) {
    return await this.request<SearchTeacher>('/v2/teachers', {
      query: { q },
    });
  }

  async getTeacherReviews(teacherId: string) {
    return await this.request<TeacherReview>(
      `/v2/student/teachers/${teacherId}/reviews`
    );
  }

  async searchSubjects(q: string) {
    return await this.request<SearchSubject>('/v2/subjects', {
      query: { q },
    });
  }

  async getSubjectReviews(subjectId: string) {
    return await this.request<SubjectInfo>(
      `/v2/student/subjects/${subjectId}/reviews`
    );
  }

  async getStatsClasses(params: {
    season: string;
    page?: number;
    limit?: number;
    sort?: 'deficit' | 'ratio' | 'vagas' | 'requisicoes';
    courseId?: number;
    turno?: string;
  }) {
    return await this.request<StatsClasses>(
      '/v2/components/statistics/classes',
      {
        query: params,
      }
    );
  }

  async getStatsCourses(params: {
    season: string;
    page?: number;
    limit?: number;
    sort?: 'deficit' | 'ratio' | 'vagas' | 'requisicoes';
    courseId?: number;
    turno?: string;
  }) {
    return await this.request<StatsCourses>(
      '/v2/components/statistics/courses',
      {
        query: params,
      }
    );
  }

  async getStatsSubjects(params: {
    season: string;
    page?: number;
    limit?: number;
    sort?: 'deficit' | 'ratio' | 'vagas' | 'requisicoes';
    courseId?: number;
    turno?: string;
  }) {
    return await this.request<StatsSubjects>(
      '/v2/components/statistics/subjects',
      {
        query: params,
      }
    );
  }

  async getStatsCourseNames() {
    return await this.request<CourseName[]>('/v2/courses');
  }

  async getStatisticsOverview(params: { season: string }) {
    return await this.request<StatsOverview>(
      '/v2/components/statistics/overview',
      {
        query: params,
      }
    );
  }

  async getUsageStatistics(params: { season: string }) {
    return await this.request<StatsUsage>('/v2/components/statistics/usage', {
      query: params,
    });
  }

  async getCrHistory() {
    return await this.request<QuadInformation[]>('/v2/histories/coefficients');
  }

  async getDistribution(type: CoefficientDistributionType = 'cr') {
    return await this.request<CoefficientDistributionData[]>(
      '/v2/histories/distribution',
      { query: { type } }
    );
  }

  async getHistoriesGraduations() {
    return await this.request<HistoriesGraduations>(
      '/v2/histories/graduations'
    );
  }

  async sendResults(sessionId: string, sessKey: string) {
    return await this.request<{ msg: string }>('/v2/components/archives', {
      headers: { 'sess-key': sessKey, 'session-id': sessionId },
      method: 'POST',
    });
  }

  async sendHelpForm(formData: FormData) {
    return await this.request<HelpFormResult>('/v2/help/requests', {
      body: formData,
      method: 'POST',
    });
  }

  async searchWhatsappComponents(season: string) {
    return await this.request<SearchComponentItem[]>('v2/components', {
      query: { season },
    });
  }

  async getWhatsappComponentsByUser(params: { season?: string }) {
    return await this.request<SearchComponentItem[]>(
      '/v2/enrollments/components',
      {
        query: params,
      }
    );
  }

  async getWhatsappCourses() {
    return await this.request<SearchCourseItem[]>(
      '/components/curriculum/subjects'
    );
  }
}
