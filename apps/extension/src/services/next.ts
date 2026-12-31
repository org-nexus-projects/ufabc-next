import { NextApiConnector } from '@next/connectors/next-api';
import type {
  Component,
  MatriculaStudent,
  UpdatedStudent,
} from '@next/connectors/schemas/next-api';
import { logger } from '@/utils/logger';
import { storage } from '#imports';
import { FetchError } from 'ofetch';

export type { Component, MatriculaStudent, UpdatedStudent };
export type { Student } from './ufabc-parser';

export type SigHistory = {
  ra: string;
  grade: string;
  course: string;
  components: Array<{
    grade: 'A' | 'B' | 'C' | 'D' | 'O' | 'F' | 'E' | null;
    name: string;
    status: string | null;
    year: string;
    period: '1' | '2' | '3';
    UFCode: string;
    category: 'mandatory' | 'free' | 'limited';
    credits: number;
  }>;
};

export type Grade = 'A' | 'B' | 'C' | 'D' | 'O' | 'F';

export type SubjectDistribution = {
  conceito: Grade;
  count: number;
};

export type TeacherDistribution = {
  conceito: Grade;
  count: number;
  cr_medio: number;
  eadCount?: number | null;
};

export type SubjectDetailedReview = {
  _id: {
    _id?: string;
    mainTeacher: string | null;
    name?: string;
  };
  distribution: SubjectDistribution[];
  count: number;
  cr_professor: number | string;
  teacher: {
    _id: string;
    name: string;
  } | null;
};

export type TeacherDetailedReview = {
  _id: {
    _id: string;
    name: string;
  };
  distribution: TeacherDistribution[];
  count: number;
  eadCount: number;
};

export type SubjectReview = {
  subject: {
    name: string;
  };
  general: {
    count: number;
    distribution: SubjectDistribution[];
  };
  specific: SubjectDetailedReview[];
};

export type TeacherReview = {
  teacher: {
    name: string;
  };
  general: {
    count: number;
    eadCount: number;
    distribution: TeacherDistribution[];
  };
  specific: TeacherDetailedReview[];
};

const SESSION_TOKEN_KEY = 'session:studentToken' as const;

export async function getStudentToken() {
  return await storage.getItem<string>(SESSION_TOKEN_KEY);
}

export async function clearStudentToken() {
  await storage.removeItem(SESSION_TOKEN_KEY);
}

async function storeStudentToken(token: string) {
  await storage.setItem(SESSION_TOKEN_KEY, token);
}

const nextApiConnector = new NextApiConnector({
  baseURL: __NEXT_API_BASE_URL__,
  getAuthToken: getStudentToken,
});

export async function exchangeStudentSession(
  provider: 'sigaa' | 'matricula' | 'moodle',
  credentials: { sessionId: string; viewId?: string; sessKey?: string }
) {
  const response = await nextApiConnector.createSession(provider, credentials);
  await storeStudentToken(response.token);
  return response.token;
}

type SyncHistory = {
  sessionId: string;
  viewState: string;
};

export async function syncHistoryV2(data: SyncHistory) {
  await exchangeStudentSession('sigaa', {
    sessionId: data.sessionId,
    viewId: data.viewState,
  });
  await nextApiConnector.syncSigaaStudent(data.sessionId, data.viewState);
}

export async function sendResults(results: {
  sessionToken: string | null;
  sessKey: string | null;
}) {
  if (!results.sessionToken || !results.sessKey) {
    logger.warn(
      results,
      '[sendResults] Token de sessão ou sessKey inválido(s), abortando envio.'
    );
    return;
  }

  try {
    await exchangeStudentSession('moodle', {
      sessKey: results.sessKey,
      sessionId: results.sessionToken,
    });
    return await nextApiConnector.sendResults(
      results.sessionToken,
      results.sessKey
    );
  } catch (error) {
    logger.error({ error }, '[sendResults] Erro ao enviar dados');
  }
}

export async function getSubjectReviews(subjectId: string) {
  return (await nextApiConnector.getSubjectReviews(
    subjectId
  )) as unknown as SubjectReview;
}

export async function getTeacherReviews(teacherId: string) {
  return (await nextApiConnector.getTeacherReviews(
    teacherId
  )) as unknown as TeacherReview;
}

export async function getComponents() {
  return nextApiConnector.getEntityComponents();
}

async function requestKicks(kickId: string, studentId?: number) {
  return (await nextApiConnector.getComponentKicks(kickId, {
    studentId,
  })) as unknown as KicksInfo[];
}

export async function getKicksInfo(
  kickId: string,
  studentId?: number,
  sessionId?: string | null
) {
  try {
    return await requestKicks(kickId, studentId);
  } catch (error) {
    const isUnauthorized = error instanceof FetchError && error.status === 401;

    if (!isUnauthorized || !sessionId) {
      throw error;
    }

    await exchangeStudentSession('matricula', { sessionId });
    return await requestKicks(kickId, studentId);
  }
}

export type KicksInfo = {
  studentId: number;
  cr: number | '-';
  cp: number;
  ik: string;
  reserva: boolean;
  curso: string;
  turno: 'Matutino' | 'Noturno';
};

export async function getStudent() {
  return await nextApiConnector.getStudent();
}

type SyncMatriculaStudentParams = {
  studentId: number | null;
  graduationId: number | null;
};

export async function syncMatriculaStudent({
  studentId,
  graduationId,
}: SyncMatriculaStudentParams) {
  return await nextApiConnector.syncMatriculaStudent({
    graduationId: graduationId ?? undefined,
    studentId: studentId ?? undefined,
  });
}
