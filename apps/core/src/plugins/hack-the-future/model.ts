import { model, Schema } from 'mongoose';

export const campaignLeadCollection = 'campaign_leads';
export const CAMPAIGN = 'hack-the-future';

const campaignLeadSchema = new Schema(
  {
    campaign: { required: true, type: String },
    name: { required: true, type: String },
    whatsapp: { required: true, type: String },
    whatsappAttemptedAt: Date,
    whatsappAttempts: { default: 0, type: Number },
    whatsappMessageId: String,
    whatsappNextAttemptAt: Date,
    whatsappQueuedAt: Date,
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
// oxlint-disable-next-line sort-keys -- Equality fields precede the scheduling range in MongoDB.
campaignLeadSchema.index({
  campaign: 1,
  whatsappStatus: 1,
  whatsappNextAttemptAt: 1,
});

export const CampaignLead = model('campaign_leads', campaignLeadSchema);
