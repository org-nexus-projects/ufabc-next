import type {
  Comment,
  CreateCommentRequest,
  GetCommentResponse,
  UpdateCommentRequest,
} from './types';

import { api } from './api';

export const Comments = {
  get: async (teacherId: string, subjectId: string, pageParam = 0) => {
    const params: Record<string, string | number> = {
      limit: 10,
      page: pageParam,
      teacherId,
    };
    if (subjectId) {
      params.subjectId = subjectId;
    }

    const { data } = await api.get('/v2/comments', { params });
    return data as GetCommentResponse;
  },
  getUserComment: async (enrollmentId: string) => {
    const { data } = await api.get(`/comments/enrollment/${enrollmentId}`);
    return data as Comment;
  },
  create: (data: CreateCommentRequest) => api.post('/v2/comments', data),
  update: ({ id, comment }: UpdateCommentRequest) =>
    api.patch(`/v2/comments/${id}`, { comment }),
  like: (id: string) =>
    api.post(`/v2/comments/${id}/reactions`, { kind: 'like' }),
  recommendation: (id: string) =>
    api.post(`/v2/comments/${id}/reactions`, { kind: 'recommendation' }),
  removeLike: (id: string) => api.delete(`/v2/comments/${id}/reactions/like`),
  removeRecommendation: (id: string) =>
    api.delete(`/v2/comments/${id}/reactions/recommendation`),
};
