import { model, Schema } from 'mongoose';

export const CAMPAIGN_CONFIRMATION_STATUS = [
  'pending_request',
  'requested',
  'awaiting_delivery',
  'delivered',
  'pending_review',
  'failed',
] as const;

export const confirmationKeyPrefix = 'campaign-confirmation-';
export const requestRetriesExhausted = 'request_retries_exhausted';

const campaignLeadSchema = new Schema(
  {
    campaign: { required: true, type: String },
    name: { required: true, type: String },
    whatsapp: { required: true, type: String },
    confirmationStatusAt: { default: null, type: Date },
    confirmationStatusReason: String,
    confirmationStatus: {
      default: 'pending_request',
      enum: CAMPAIGN_CONFIRMATION_STATUS,
      required: true,
      type: String,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export const CampaignLead = model('campaign_leads', campaignLeadSchema);
