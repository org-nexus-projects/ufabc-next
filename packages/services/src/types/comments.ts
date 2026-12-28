import type { Concept } from './concepts';

export type Comment = {
  _id: string;
  comment: string;
  createdAt: string;
  enrollment: {
    conceito: Concept;
    quad: number;
    season?: string;
    year: number;
  };
  myReactions: {
    like: boolean;
    recommendation: boolean;
  };
  reactionsCount?: {
    like?: number;
    recommendation?: number;
  };
  subject: {
    name: string;
  };
};

export type GetCommentResponse = {
  data: Comment[];
  total: number;
};

export type CreateCommentRequest = {
  comment: string;
  enrollment: string;
  type: string;
};

export type UpdateCommentRequest = {
  id: string;
  comment: string;
};
