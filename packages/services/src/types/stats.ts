export type StatsClass = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  turma: string;
  turno: 'diurno' | 'noturno';
  vagas: number;
};

export type StatsCourse = {
  deficit: number;
  ratio: number;
  requisicoes: number;
  vagas: number;
  _id: number;
};

export type StatsSubject = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  vagas: number;
};

export type CourseName = {
  curso_id: number;
  name: string;
};

export type StatsUsage = {
  teachers: number;
  totalAlunos: number;
  subjects: number;
  users: number;
  currentAlunos: number;
  comments: number;
  enrollments: number;
};

export type PageableReturn<T> = {
  data: T[];
  total: number;
};

export type StatsOverview = {
  deficit: number;
};
