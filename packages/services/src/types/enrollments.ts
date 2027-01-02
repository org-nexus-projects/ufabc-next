import type { Concept } from './concepts';

export type EnrollmentTeacherComment = {
  _id: string;
  comment: string;
};

export type EnrollmentTeacher = {
  _id: string;
  name: string;
  comment?: EnrollmentTeacherComment;
};

export type EnrollmentSubject = {
  _id: string;
  creditos?: number | null;
  name: string;
};

export type Enrollment = {
  _id: string;
  ca_acumulado?: number | null;
  comments?: string[];
  conceito: Concept;
  cp_acumulado?: number | null;
  cr_acumulado?: number | null;
  creditos: number;
  disciplina: string;
  identifier?: string | null;
  pratica?: EnrollmentTeacher | null;
  quad: number;
  season?: string | null;
  subject: EnrollmentSubject;
  teoria?: EnrollmentTeacher | null;
  uf_cod_turma?: string | null;
  updatedAt: string;
  year: number;
};
