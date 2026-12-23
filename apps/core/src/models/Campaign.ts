import { model, Schema } from 'mongoose';

export const CAMPAIGN_STATUS = ['draft', 'active', 'closed'] as const;
export const campaignSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const campaignSchema = new Schema(
  {
    slug: { match: campaignSlugPattern, required: true, type: String },
    name: { required: true, type: String },
    status: { enum: CAMPAIGN_STATUS, required: true, type: String },
    confirmationMessage: {
      maxlength: 1024,
      required: true,
      trim: true,
      type: String,
    },
  },
  { autoIndex: false, versionKey: false }
);

export const Campaign = model('campaigns', campaignSchema);
