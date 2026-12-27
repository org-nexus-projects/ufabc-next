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
    const { data } = await api.post('/v2/accounts/sign-up', { ra });
    return data as SignUpResponse;
  },
  confirmSignup: async (token: string) => {
    const { data } = await api.post('/users/confirm', { token });
    return data as UserConfirmResponse;
  },
  resendEmail: () => api.post('/users/resend'),
  recovery: (ra: string) => api.post('/v2/accounts/recover', { ra }),
  createGoogleLink: async () => {
    const { data } = await api.post('/users/google-link');
    return data as GoogleLinkResponse;
  },
  delete: () => api.delete('/users/remove'),
  info: async () => {
    const { data } = await api.get('/users/info');
    return data as User;
  },
};
