import type { DirectMessageWebhookResult } from '@next/connectors/communications';
import type { FastifyInstance } from 'fastify';

import { JOB_NAMES } from '@/constants.js';
import {
  CampaignLeadSaveFailed,
  CampaignNotActive,
  CampaignNotFound,
} from '@/errors/custom-errors.js';
import { CampaignLeadsMapper } from '@/mappers/campaign-leads-mapper.js';
import { confirmationKeyPrefix } from '@/models/CampaignLead.js';
import { CampaignLeadsRepository } from '@/repositories/campaign-leads-repository.js';
import type { CampaignLeadBody } from '@/schemas/v2/campaign-leads.js';

import { BaseService } from './base-service.js';
import type { BaseServiceOptions } from './base-service.js';

const pendingRecoveryAge = 5 * 60_000;
const confirmationStatus = {
  awaiting_delivery: 'awaiting_delivery',
  delivered: 'delivered',
  manual_review: 'pending_review',
  failed: 'failed',
} as const;

export class CampaignLeadsService extends BaseService {
  private readonly repository: CampaignLeadsRepository;
  private readonly mapper = new CampaignLeadsMapper();

  constructor(
    private readonly app: FastifyInstance,
    options: BaseServiceOptions = {}
  ) {
    super(options);
    this.repository = new CampaignLeadsRepository({
      globalTraceId: this.globalTraceId,
    });
  }

  async registerLead(slug: string, { nome, whatsapp }: CampaignLeadBody) {
    let lead;
    try {
      const campaign = await this.repository.findCampaign(slug);
      if (!campaign) throw new CampaignNotFound();
      if (campaign.status !== 'active') throw new CampaignNotActive();

      lead = await this.repository.createLead(slug, nome, whatsapp);
    } catch (error) {
      if (
        error instanceof CampaignNotFound ||
        error instanceof CampaignNotActive
      )
        throw error;
      this.logger.error(
        {
          campaign: slug,
          errorType: error instanceof Error ? error.name : undefined,
        },
        'Failed to save a campaign lead'
      );
      throw new CampaignLeadSaveFailed();
    }
    if (!lead)
      return { statusCode: 200 as const, body: this.mapper.toSignupResponse() };

    const leadId = lead._id.toString();
    try {
      await this.enqueueConfirmation(leadId, this.globalTraceId);
    } catch (error) {
      this.logger.error(
        { leadId, errorType: error instanceof Error ? error.name : undefined },
        'Failed to enqueue campaign lead confirmation'
      );
    }
    return { statusCode: 201 as const, body: this.mapper.toSignupResponse() };
  }

  async exportLeads(slug: string) {
    if (!(await this.repository.findCampaign(slug)))
      throw new CampaignNotFound();
    return this.mapper.toCsv(await this.repository.listLeads(slug));
  }

  async requestConfirmation(leadId: string, finalAttempt: boolean) {
    try {
      const lead = await this.repository.findPendingLead(leadId);
      if (!lead) return;

      const campaign = await this.repository.findCampaign(lead.campaign);
      if (!campaign) throw new CampaignNotFound();

      await this.app
        .createCommunicationsConnector(this.globalTraceId)
        .sendDirectMessage({
          idempotencyKey: confirmationKeyPrefix + leadId,
          text: campaign.confirmationMessage,
          whatsapp: lead.whatsapp,
        });
      await this.repository.markRequested(leadId);
    } catch (error) {
      if (finalAttempt) {
        try {
          await this.repository.markRequestExhausted(leadId);
        } catch (exhaustionError) {
          this.logger.error(
            { err: exhaustionError, leadId },
            'Failed to record exhausted campaign confirmation attempts'
          );
        }
      }
      throw error;
    }
  }

  async recoverPendingConfirmations() {
    const pending = this.repository.pendingLeadsForRecovery(
      new Date(Date.now() - pendingRecoveryAge)
    );
    try {
      for await (const { _id } of pending) {
        const leadId = _id.toString();
        await this.enqueueConfirmation(leadId, leadId);
      }
    } finally {
      await pending.close();
    }
  }

  async applyDirectMessageStatusChange(
    data: DirectMessageWebhookResult & { idempotencyKey: string },
    occurredAt: Date
  ) {
    if (!data.idempotencyKey.startsWith(confirmationKeyPrefix)) return;
    const leadId = data.idempotencyKey.slice(confirmationKeyPrefix.length);
    if (!/^[a-f0-9]{24}$/u.test(leadId)) return;

    await this.repository.applyConfirmation(
      leadId,
      confirmationStatus[data.status],
      occurredAt,
      data.status === 'failed' ? data.reason : undefined
    );
  }

  private async enqueueConfirmation(leadId: string, globalTraceId: string) {
    await this.app.manager.dispatch(
      JOB_NAMES.REQUEST_CAMPAIGN_LEAD_CONFIRMATION,
      { globalTraceId, leadId },
      { deduplication: { id: confirmationKeyPrefix + leadId } }
    );
  }
}
