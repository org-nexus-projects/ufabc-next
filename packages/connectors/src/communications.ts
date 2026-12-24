import { z } from 'zod';

import { BaseRequester } from './base-requester.ts';
import { BaseConnectorError } from './errors/base-error.ts';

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

export const directMessageResult = z.discriminatedUnion('status', [
  z.object({
    messageId: z.string().min(1).max(128),
    status: z.enum(['awaiting_delivery', 'delivered']),
  }),
  z.object({
    status: z.literal('failed'),
    reason: z.enum([
      'number_not_on_whatsapp',
      'no_active_session',
      'whatsapp_lookup_unavailable',
    ]),
  }),
  z.object({ status: z.literal('manual_review') }),
]);
export type DirectMessageWebhookResult = z.infer<typeof directMessageResult>;

export class CommunicationsConnector extends BaseRequester {
  constructor(config: CommunicationsConfig, globalTraceId?: string) {
    if (
      config.COMMUNICATIONS_URL === undefined ||
      config.COMMUNICATIONS_URL === ''
    ) {
      throw new BaseConnectorError(
        'COMMUNICATIONS_URL is not configured',
        'COMMUNICATIONS_URL_NOT_CONFIGURED',
        undefined,
        'Configure COMMUNICATIONS_URL before requesting a direct message'
      );
    }
    super({
      baseURL: config.COMMUNICATIONS_URL,
      defaultHeaders: { 'x-internal-token': config.INTERNAL_TOKEN },
      globalTraceId,
      redactRequestBody: true,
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

  async sendDirectMessage(body: DirectMessage) {
    const response = await this.requester.raw('/v2/messages/direct', {
      body,
      method: 'POST',
      redirect: 'error',
      retry: 0,
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok)
      throw new BaseConnectorError(
        'Direct message request was not acknowledged',
        'COMMUNICATIONS_DIRECT_MESSAGE_NOT_ACKNOWLEDGED',
        response.status,
        'Communications did not return a successful HTTP status'
      );
  }
}
