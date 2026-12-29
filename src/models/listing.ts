import { model, models, Model, Schema, Types } from "mongoose";

export const LISTING_STATUSES = [
  "draft",
  "available",
  "claimed",
  "picked_up",
  "delivered",
  "cancelled",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export interface ListingRecord {
  seedKey?: string;
  donorId: Types.ObjectId;
  title?: string;
  description?: string;
  ingredients?: string[];
  allergens?: string[];
  storage?: string | null;
  photoUrl?: string | null;
  area?: string | null;
  address?: string | null;
  category?: string;
  servings?: number;
  expiresAt?: Date;
  pickupDeadline?: Date;
  lat?: number;
  lng?: number;
  status: ListingStatus;
  claimedBy?: Types.ObjectId | null;
  claimedAt?: Date | null;
  pickupCode?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const listingSchema = new Schema<ListingRecord>(
  {
    seedKey: { type: String, trim: true },
    donorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: function (this: ListingRecord) { return this.status !== "draft"; }, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1200 },
    ingredients: { type: [String], default: [] },
    allergens: { type: [String], default: [] },
    storage: { type: String, trim: true, maxlength: 500, default: null },
    photoUrl: { type: String, trim: true, maxlength: 2048, default: null },
    area: { type: String, trim: true, maxlength: 120, default: null },
    address: { type: String, trim: true, maxlength: 500, default: null },
    category: { type: String, required: function (this: ListingRecord) { return this.status !== "draft"; }, trim: true, maxlength: 80 },
    servings: { type: Number, required: function (this: ListingRecord) { return this.status !== "draft"; }, min: 1 },
    expiresAt: { type: Date, required: function (this: ListingRecord) { return this.status !== "draft"; } },
    pickupDeadline: { type: Date, required: function (this: ListingRecord) { return this.status !== "draft"; } },
    lat: { type: Number, required: function (this: ListingRecord) { return this.status !== "draft"; }, min: -90, max: 90 },
    lng: { type: Number, required: function (this: ListingRecord) { return this.status !== "draft"; }, min: -180, max: 180 },
    status: { type: String, enum: LISTING_STATUSES, default: "draft", required: true },
    claimedBy: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    claimedAt: { type: Date, default: null },
    pickupCode: { type: String, select: false },
  },
  { collection: "listings", timestamps: true },
);

listingSchema.index({ seedKey: 1 }, { unique: true, sparse: true });
listingSchema.index({ status: 1, expiresAt: 1 });
listingSchema.index({ status: 1, claimedAt: -1 });
listingSchema.index({ donorId: 1, createdAt: -1 });

export const ListingModel =
  (models.Listing as Model<ListingRecord> | undefined) ?? model<ListingRecord>("Listing", listingSchema);
