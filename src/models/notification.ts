import { model, models, Model, Schema, Types } from "mongoose";

export const NOTIFICATION_TYPES = [
  "listing_published",
  "listing_cancelled",
  "listing_claimed",
  "claim_cancelled",
  "volunteer_assigned",
  "delivery_picked_up",
  "delivery_delivered",
  "delivery_failed",
  "organization_decision",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationRecord {
  userId: Types.ObjectId;
  type: NotificationType;
  listingId?: Types.ObjectId | null;
  title: string;
  message: string;
  readAt?: Date | null;
  createdAt?: Date;
}

const notificationSchema = new Schema<NotificationRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", default: null },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    readAt: { type: Date, default: null },
  },
  { collection: "notifications", timestamps: true },
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

export const NotificationModel =
  (models.Notification as Model<NotificationRecord> | undefined) ??
  model<NotificationRecord>("Notification", notificationSchema);
