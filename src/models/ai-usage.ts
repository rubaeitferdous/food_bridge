import { model, models, Model, Schema } from "mongoose";

export interface AiUsageRecord {
  key: string;
  count: number;
  expiresAt: Date;
}

const aiUsageSchema = new Schema<AiUsageRecord>(
  {
    key: { type: String, required: true },
    count: { type: Number, min: 0, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "aiusages", timestamps: true },
);

aiUsageSchema.index({ key: 1 }, { unique: true });
aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AiUsageModel =
  (models.AiUsage as Model<AiUsageRecord> | undefined) ?? model<AiUsageRecord>("AiUsage", aiUsageSchema);
