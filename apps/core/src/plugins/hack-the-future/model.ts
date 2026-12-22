import { model, Schema } from 'mongoose';

export const campaignLeadCollection = 'campaign_leads';
export const CAMPAIGN = 'hack-the-future';
export const confirmationKeyPrefix = 'shirt-confirmation-';

const campaignLeadSchema = new Schema(
  {
    campaign: { required: true, type: String },
    name: { required: true, type: String },
    whatsapp: { required: true, type: String },
    whatsappEventKeys: { default: undefined, type: [String] },
    whatsappLastEventAt: Date,
    whatsappMessageId: String,
    whatsappQueuedAt: Date,
    whatsappRequestExhaustedAt: Date,
    whatsappReviewAt: Date,
    whatsappStatus: {
      default: 'pending',
      enum: ['pending', 'queued', 'manual_review', 'sent', 'failed'] as const,
      required: true,
      type: String,
    },
  },
  {
    autoIndex: true,
    timestamps: true,
  }
);

campaignLeadSchema.index({ campaign: 1, whatsapp: 1 }, { unique: true });
campaignLeadSchema.index(
  { whatsappEventKeys: 1 },
  { sparse: true, unique: true }
);
campaignLeadSchema.index(
  { campaign: 1, createdAt: 1 },
  { partialFilterExpression: { whatsappStatus: 'pending' } }
);

export const CampaignLead = model('campaign_leads', campaignLeadSchema);
