import "server-only";

import { Types } from "mongoose";
import { generatePickupCode } from "@/lib/pickup-code";
import { DeliveryModel } from "@/models/delivery";

export async function ensureAssignedPickupCodes(listingIds: Types.ObjectId[]): Promise<void> {
  if (listingIds.length === 0) return;

  const missing = await DeliveryModel.find({
    listingId: { $in: listingIds },
    status: "assigned",
    pickupCode: { $exists: false },
  })
    .select("_id")
    .lean<Array<{ _id: Types.ObjectId }>>();

  await Promise.all(
    missing.map((delivery) =>
      DeliveryModel.updateOne(
        { _id: delivery._id, status: "assigned", pickupCode: { $exists: false } },
        { $set: { pickupCode: generatePickupCode() } },
      ),
    ),
  );
}
