import { model, Schema } from 'mongoose';

export const campaignLeadCollection = 'campaign_leads';
export const CAMPAIGN = 'hack-the-future';

const campaignLeadSchema = new Schema(
  {
    campaign: { type: String, required: true },
    name: { type: String, required: true },
    whatsapp: { type: String, required: true },
    whatsappStatus: {
      type: String,
      enum: ['pending', 'sending', 'sent', 'uncertain'] as const,
      default: 'pending',
      required: true,
    },
    whatsappAttemptedAt: Date,
    whatsappReceiptCheckedAt: Date,
  },
  {
    timestamps: true,
    autoIndex: true,
  }
);

campaignLeadSchema.index({ campaign: 1, whatsapp: 1 }, { unique: true });
campaignLeadSchema.index({
  campaign: 1,
  whatsappStatus: 1,
  whatsappAttemptedAt: 1,
});

export const CampaignLead = model('campaign_leads', campaignLeadSchema);
