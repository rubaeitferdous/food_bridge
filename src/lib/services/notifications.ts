import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { NotificationModel, type NotificationType } from "@/models/notification";
import { UserModel } from "@/models/user";

export type { NotificationType } from "@/models/notification";

export type NotificationDto = {
  id: string;
  type: NotificationType;
  listingId: string | null;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};

export async function createUserNotifications(
  userIds: readonly string[],
  notification: {
    type: NotificationType;
    listingId?: string;
    title: string;
    message: string;
  },
): Promise<void> {
  const uniqueIds = [...new Set(userIds)].filter(Types.ObjectId.isValid);
  if (uniqueIds.length === 0) return;

  await connectToDatabase();
  await NotificationModel.insertMany(
    uniqueIds.map((userId) => ({
      userId: new Types.ObjectId(userId),
      type: notification.type,
      listingId: notification.listingId && Types.ObjectId.isValid(notification.listingId)
        ? new Types.ObjectId(notification.listingId)
        : null,
      title: notification.title,
      message: notification.message,
    })),
    { ordered: true },
  );
}

export async function getUserIdsByRole(role: "admin" | "charity" | "volunteer"): Promise<string[]> {
  await connectToDatabase();
  const users = await UserModel.find({ role }).select("_id").lean<Array<{ _id: Types.ObjectId }>>();
  return users.map((user) => user._id.toString());
}

export async function getOrganizationUserIds(organizationId: Types.ObjectId): Promise<string[]> {
  await connectToDatabase();
  const users = await UserModel.find({ organizationId }).select("_id").lean<Array<{ _id: Types.ObjectId }>>();
  return users.map((user) => user._id.toString());
}

export async function getUserNotifications(userId: string): Promise<{
  notifications: NotificationDto[];
  unreadCount: number;
}> {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid notification owner ID.");
  await connectToDatabase();
  const userObjectId = new Types.ObjectId(userId);
  const [documents, unreadCount] = await Promise.all([
    NotificationModel.find({ userId: userObjectId })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    NotificationModel.countDocuments({ userId: userObjectId, readAt: null }),
  ]);
  return {
    notifications: documents.map((item) => {
      if (!item.createdAt) throw new Error("Notification is missing its creation time.");
      return {
        id: item._id.toString(),
        type: item.type,
        listingId: item.listingId?.toString() ?? null,
        title: item.title,
        message: item.message,
        readAt: item.readAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      };
    }),
    unreadCount,
  };
}

export async function markUserNotificationsRead(userId: string): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid notification owner ID.");
  await connectToDatabase();
  await NotificationModel.updateMany(
    { userId: new Types.ObjectId(userId), readAt: null },
    { $set: { readAt: new Date() } },
  );
}
