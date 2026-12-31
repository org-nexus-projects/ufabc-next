import type {
  CourseName,
  PageableReturn,
  StatsClass,
  StatsCourse,
  StatsOverview,
  StatsSubject,
  StatsUsage,
} from './types';

import { api } from './api';

export type StatsSort = 'deficit' | 'ratio' | 'vagas' | 'requisicoes';

export type StatsParams = {
  page: number;
  limit?: number;
  season: string;
  turno?: 'diurno' | 'noturno';
  courseId?: number;
  sort?: StatsSort;
};

export const StatsSubjects = {
  getAllClasses: async (params: StatsParams) => {
    const { data } = await api.get<PageableReturn<StatsClass>>(
      '/v2/components/statistics/classes',
      { params }
    );
    return data;
  },
  getAllCourses: async (params: StatsParams) => {
    const { data } = await api.get<PageableReturn<StatsCourse>>(
      '/v2/components/statistics/courses',
      { params }
    );
    return data;
  },
  getAllSubjects: async (params: StatsParams) => {
    const { data } = await api.get<PageableReturn<StatsSubject>>(
      '/v2/components/statistics/subjects',
      { params }
    );
    return data;
  },
  getAllCoursesNames: async () => {
    const { data } = await api.get<CourseName[]>('/v2/courses');
    return data;
  },
  getOverview: async (params: Pick<StatsParams, 'season'>) => {
    const { data } = await api.get<StatsOverview>(
      '/v2/components/statistics/overview',
      {
        params,
      }
    );
    return data;
  },
  getUsage: async (params: Pick<StatsParams, 'season'>) => {
    const { data } = await api.get<StatsUsage>(
      '/v2/components/statistics/usage',
      {
        params,
      }
    );
    return data;
  },
};
