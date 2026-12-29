import type {
  SearchSubject,
  SearchTeacher,
  SubjectInfo,
  TeacherReview,
  TeacherSummary,
} from './types';

import { api } from './api';

export const Reviews = {
  searchTeachers: async (q: string) => {
    const { data } = await api.get('/v2/teachers', {
      params: { q },
    });
    return data as SearchTeacher;
  },
  searchSubjects: async (q: string) => {
    const { data } = await api.get('/v2/subjects', {
      params: { q },
    });
    return data as SearchSubject;
  },
  getTeacher: async (id: string) => {
    const { data } = await api.get(`/v2/teachers/${id}/reviews`);
    return data as TeacherReview;
  },
  getSubject: async (id: string) => {
    const { data } = await api.get(`/v2/subjects/${id}/reviews`);
    return data as SubjectInfo;
  },
  getTeacherSummary: async (id: string) => {
    const { data } = await api.get(`/v2/teachers/${id}/summary`);
    return data as TeacherSummary;
  },
};
