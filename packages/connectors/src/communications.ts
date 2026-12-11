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
  private readonly endpoint: string;

  constructor(endpoint: string, traceId?: string) {
    super({
      baseURL: endpoint,
      globalTraceId: traceId,
      redactRequestBody: true,
    });
    this.endpoint = endpoint;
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
    token: string,
    body: DirectMessage
  ): Promise<DirectMessageSendResult> {
    const response = await this.requester.raw<unknown>(this.endpoint, {
      method: 'POST',
      headers: { 'x-internal-token': token },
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

  async getDirectMessageReceipt(token: string, idempotencyKey: string) {
    const url = new URL(this.endpoint);
    url.pathname = `${url.pathname.replace(/\/$/, '')}/${encodeURIComponent(idempotencyKey)}`;
    const response = await this.requester.raw<unknown>(url.href, {
      headers: { 'x-internal-token': token },
      signal: AbortSignal.timeout(5_000),
      redirect: 'error',
      retry: 0,
      ignoreResponseError: true,
    });

    return response.ok
      ? (receipt.safeParse(response._data).data?.status ?? 'unknown')
      : 'unknown';
  }
}
