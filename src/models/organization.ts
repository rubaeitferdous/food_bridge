import { model, models, Model, Schema } from "mongoose";

export const ORGANIZATION_TYPES = ["donor", "charity"] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export interface OrganizationRecord {
  slug: string;
  name: string;
  type: OrganizationType;
  verified: boolean;
  rejectReason?: string | null;
  capacity: number;
  reservedServings: number;
  lat: number;
  lng: number;
  pickupLeadMinutes: number;
}

const organizationSchema = new Schema<OrganizationRecord>(
  {
    slug: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    type: { type: String, enum: ORGANIZATION_TYPES, required: true },
    verified: { type: Boolean, default: false },
    rejectReason: { type: String, trim: true, maxlength: 500, default: null },
    capacity: { type: Number, min: 0, default: 0 },
    reservedServings: { type: Number, min: 0, default: 0 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    pickupLeadMinutes: { type: Number, min: 0, default: 0 },
  },
  { collection: "organizations", timestamps: true },
);

organizationSchema.index({ slug: 1 }, { unique: true });
organizationSchema.index({ type: 1, verified: 1 });

export const OrganizationModel =
  (models.Organization as Model<OrganizationRecord> | undefined) ??
  model<OrganizationRecord>("Organization", organizationSchema);
