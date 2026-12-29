import { model, models, Model, Schema, Types } from "mongoose";

export const DELIVERY_STATUSES = ["assigned", "picked_up", "delivered"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface DeliveryRecord {
  listingId: Types.ObjectId;
  charityId: Types.ObjectId;
  volunteerId: Types.ObjectId;
  status: DeliveryStatus;
  deliveredServings: number;
  pickupCode?: string;
  pickedUpAt?: Date | null;
  deliveredAt?: Date | null;
}

const deliverySchema = new Schema<DeliveryRecord>(
  {
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
    charityId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    volunteerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: DELIVERY_STATUSES, default: "assigned", required: true },
    deliveredServings: { type: Number, min: 0, default: 0 },
    pickupCode: { type: String, select: false },
    pickedUpAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
  },
  { collection: "deliveries", timestamps: true },
);

deliverySchema.index({ listingId: 1 }, { unique: true });
deliverySchema.index({ volunteerId: 1, status: 1 });

export const DeliveryModel =
  (models.Delivery as Model<DeliveryRecord> | undefined) ??
  model<DeliveryRecord>("Delivery", deliverySchema);
