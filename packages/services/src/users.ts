import type { User } from './types';

import { api } from './api';

export type SignUpResponse = {
  maskedEmail?: string;
  token?: string;
};

export type UserConfirmResponse = {
  token: string;
};

export type GoogleLinkResponse = {
  linkToken: string;
};

export const Users = {
  signUp: async (ra: string) => {
    const { data } = await api.post('/v2/users/sign-up', { ra });
    return data as SignUpResponse;
  },
  confirmSignup: async (token: string) => {
    const { data } = await api.post('/v2/users/me/confirmation', { token });
    return data as UserConfirmResponse;
  },
  resendEmail: () => api.post('/v2/users/me/confirmation-email'),
  recovery: (ra: string) => api.post('/v2/users/recover', { ra }),
  createGoogleLink: async () => {
    const { data } = await api.post('/v2/users/me/google-link');
    return data as GoogleLinkResponse;
  },
  delete: () => api.delete('/v2/users/me'),
  info: async () => {
    const { data } = await api.get('/v2/users/me');
    return data as User;
  },
};
