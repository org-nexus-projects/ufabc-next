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
    status: z.literal('sent'),
  }),
  z.object({ status: z.literal('failed') }),
  z.object({ status: z.literal('manual_review') }),
]);
export type DirectMessageWebhookResult = z.infer<typeof directMessageResult>;

const receipt = z.union([
  directMessageResult,
  z.object({ status: z.literal('queued') }),
]);
export type DirectMessageReceipt = z.infer<typeof receipt>;

const receiptLookup = z.union([
  receipt,
  z.object({ status: z.literal('unknown') }),
]);
export type DirectMessageReceiptLookup = z.infer<typeof receiptLookup>;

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
    const response = await this.requester<DirectMessageReceipt>(
      '/v2/messages/direct',
      {
        body,
        method: 'POST',
        redirect: 'error',
        retry: 0,
        signal: AbortSignal.timeout(12_000),
      }
    );
    return receipt.parse(response);
  }

  async getDirectMessageReceipt(idempotencyKey: string) {
    const response = await this.requester<DirectMessageReceiptLookup>(
      `/v2/messages/direct/${encodeURIComponent(idempotencyKey)}`,
      { redirect: 'error', retry: 0, signal: AbortSignal.timeout(5000) }
    );
    return receiptLookup.parse(response);
  }
}
