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
  name: string;
};

export type Enrollment = {
  _id: string;
  pratica?: EnrollmentTeacher | null;
  teoria?: EnrollmentTeacher | null;
  updatedAt: string;
  conceito: Concept;
  creditos: number;
  disciplina: string;
  quad: number;
  subject: EnrollmentSubject;
  year: number;
  comments?: string[];
};
