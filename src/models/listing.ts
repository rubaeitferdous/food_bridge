import { model, models, Model, Schema, Types } from "mongoose";

export const LISTING_STATUSES = [
  "draft",
  "available",
  "claimed",
  "picked_up",
  "delivered",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export interface ListingRecord {
  seedKey?: string;
  donorId: Types.ObjectId;
  title: string;
  description?: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
  status: ListingStatus;
  claimedBy?: Types.ObjectId | null;
  claimedAt?: Date | null;
}

const listingSchema = new Schema<ListingRecord>(
  {
    seedKey: { type: String, trim: true },
    donorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1200 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    servings: { type: Number, required: true, min: 1 },
    expiresAt: { type: Date, required: true },
    pickupDeadline: { type: Date, required: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    status: { type: String, enum: LISTING_STATUSES, default: "draft", required: true },
    claimedBy: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    claimedAt: { type: Date, default: null },
  },
  { collection: "listings", timestamps: true },
);

listingSchema.index({ seedKey: 1 }, { unique: true, sparse: true });
listingSchema.index({ status: 1, expiresAt: 1 });
listingSchema.index({ status: 1, claimedAt: -1 });
listingSchema.index({ donorId: 1, createdAt: -1 });

export const ListingModel =
  (models.Listing as Model<ListingRecord> | undefined) ?? model<ListingRecord>("Listing", listingSchema);
