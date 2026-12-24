import { mongo } from 'mongoose';

import { Campaign } from '@/models/Campaign.js';
import {
  CampaignLead,
  type CAMPAIGN_CONFIRMATION_STATUS,
  requestRetriesExhausted,
} from '@/models/CampaignLead.js';

import { BaseRepository } from './base-repository.js';

export class CampaignLeadsRepository extends BaseRepository {
  async findCampaign(slug: string) {
    return await Campaign.findOne({ slug })
      .select('status confirmationMessage')
      .lean();
  }

  async createLead(campaign: string, name: string, whatsapp: string) {
    try {
      return await CampaignLead.create({ campaign, name, whatsapp });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11_000)
        return null;
      throw error;
    }
  }

  async listLeads(campaign: string) {
    return await CampaignLead.find({ campaign })
      .select('name whatsapp createdAt confirmationStatus')
      .sort({ _id: 1 })
      .lean();
  }

  async findPendingLead(leadId: string) {
    return await CampaignLead.findOne({
      _id: leadId,
      confirmationStatus: 'pending_request',
    })
      .select('campaign whatsapp')
      .lean();
  }

  pendingLeadsForRecovery(createdBefore: Date) {
    return CampaignLead.find({
      createdAt: { $lte: createdBefore },
      confirmationStatusReason: { $ne: requestRetriesExhausted },
      confirmationStatus: 'pending_request',
    })
      .sort({ createdAt: 1 })
      .select('_id')
      .lean()
      .cursor({ batchSize: 20 });
  }

  async markRequested(leadId: string) {
    await CampaignLead.updateOne(
      { _id: leadId, confirmationStatus: 'pending_request' },
      {
        $set: { confirmationStatus: 'requested' },
        $unset: { confirmationStatusReason: 1 },
      }
    );
  }

  async markRequestExhausted(leadId: string) {
    await CampaignLead.updateOne(
      { _id: leadId, confirmationStatus: 'pending_request' },
      { $set: { confirmationStatusReason: requestRetriesExhausted } }
    );
  }

  async applyConfirmation(
    leadId: string,
    status: (typeof CAMPAIGN_CONFIRMATION_STATUS)[number],
    occurredAt: Date,
    reason?: string
  ) {
    await CampaignLead.updateOne(
      {
        _id: leadId,
        $or: [
          { confirmationStatusAt: null },
          { confirmationStatusAt: { $lt: occurredAt } },
        ],
      },
      {
        $set: {
          confirmationStatus: status,
          confirmationStatusAt: occurredAt,
          ...(reason && { confirmationStatusReason: reason }),
        },
        ...(!reason && { $unset: { confirmationStatusReason: 1 } }),
      }
    );
  }
}
