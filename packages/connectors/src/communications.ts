import { z } from 'zod';

import { BaseRequester } from './base-requester.ts';

type SendAnnouncementParams = {
  courseIdentifier: number;
  season: string;
  message: string;
};

type SendAnnouncementResponse = {
  message: string;
};

type CommunicationsConfig = {
  COMMUNICATIONS_URL?: string;
  INTERNAL_TOKEN: string;
};

type DirectMessage = {
  idempotencyKey: string;
  whatsapp: string;
  text: string;
};

type DirectMessageSendResult = {
  status: 'sent' | 'pending' | 'uncertain';
  statusCode: number;
};

const receipt = z.object({ status: z.enum(['sent', 'uncertain']) });
const providerError = z.object({ code: z.string() });

export class CommunicationsConnector extends BaseRequester {
  constructor(config: CommunicationsConfig, globalTraceId?: string) {
    if (!config.COMMUNICATIONS_URL) {
      throw new Error('COMMUNICATIONS_URL is not configured');
    }
    super({
      baseURL: config.COMMUNICATIONS_URL,
      globalTraceId,
      redactRequestBody: true,
      defaultHeaders: { 'x-internal-token': config.INTERNAL_TOKEN },
    });
  }

  async sendAnnouncement(params: SendAnnouncementParams) {
    const { courseIdentifier, season, message } = params;

    return await this.request<SendAnnouncementResponse>(
      '/groups/announcements',
      {
        body: {
          courseIdentifier,
          message,
          season,
        },
        method: 'POST',
      }
    );
  }

  async sendDirectMessage(
    body: DirectMessage
  ): Promise<DirectMessageSendResult> {
    const response = await this.requester.raw<unknown>('/v2/messages/direct', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(12_000),
      redirect: 'error',
      retry: 0,
      ignoreResponseError: true,
    });

    const statusCode = response.status;
    if (response.ok)
      return { status: receipt.parse(response._data).status, statusCode };

    const code = providerError.safeParse(response._data).data?.code;
    const notAttempted =
      (statusCode === 401 && code === 'COM0012') ||
      (statusCode === 503 && code === 'COM0010') ||
      (statusCode === 429 && code === 'COM0017');
    return { status: notAttempted ? 'pending' : 'uncertain', statusCode };
  }

  async getDirectMessageReceipt(idempotencyKey: string) {
    const response = await this.requester.raw<unknown>(
      `/v2/messages/direct/${encodeURIComponent(idempotencyKey)}`,
      {
        signal: AbortSignal.timeout(5_000),
        redirect: 'error',
        retry: 0,
        ignoreResponseError: true,
      }
    );

    return response.ok
      ? (receipt.safeParse(response._data).data?.status ?? 'unknown')
      : 'unknown';
  }
}
