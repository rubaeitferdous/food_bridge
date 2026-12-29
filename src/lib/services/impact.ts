import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { DeliveryModel } from "@/models/delivery";
import { ListingModel } from "@/models/listing";
import type { UserRole } from "@/models/user";
import type { WeeklyImpactMetrics } from "@/lib/impact-summary";

export async function getWeeklyImpactMetrics(
  role: UserRole,
  userId: string,
  now: Date = new Date(),
): Promise<WeeklyImpactMetrics> {
  await connectToDatabase();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const ownerFilter = role === "donor"
    ? { donorId: new Types.ObjectId(userId) }
    : {};

  const [listingsPosted, listingsClaimed, delivered] = await Promise.all([
    ListingModel.countDocuments({ ...ownerFilter, createdAt: { $gte: since } }),
    ListingModel.countDocuments({
      ...ownerFilter,
      claimedAt: { $gte: since },
      status: { $in: ["claimed", "picked_up", "delivered"] },
    }),
    DeliveryModel.aggregate<{ deliveriesCompleted: number; servingsDelivered: number }>([
      { $match: { status: "delivered", updatedAt: { $gte: since } } },
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          as: "listing",
        },
      },
      { $unwind: "$listing" },
      ...(role === "donor" ? [{ $match: { "listing.donorId": new Types.ObjectId(userId) } }] : []),
      {
        $group: {
          _id: null,
          deliveriesCompleted: { $sum: 1 },
          servingsDelivered: { $sum: "$deliveredServings" },
        },
      },
    ]),
  ]);

  return {
    listingsPosted,
    listingsClaimed,
    deliveriesCompleted: delivered[0]?.deliveriesCompleted ?? 0,
    servingsDelivered: delivered[0]?.servingsDelivered ?? 0,
  };
}
