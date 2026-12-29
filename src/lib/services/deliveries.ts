import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { resolveDeliveredServings } from "@/lib/delivery-rules";
import { canTransitionDeliveryStatus } from "@/lib/matching";
import { generatePickupCode, isPickupCodeValid } from "@/lib/pickup-code";
import { ensureAssignedPickupCodes } from "@/lib/services/pickup-codes";
import {
  createUserNotifications,
  getOrganizationUserIds,
  getUserIdsByRole,
  type NotificationType,
} from "@/lib/services/notifications";
import { DeliveryModel, type DeliveryStatus } from "@/models/delivery";
import { ListingModel, type ListingStatus } from "@/models/listing";
import { OrganizationModel } from "@/models/organization";
import { UserModel } from "@/models/user";

export type DeliverySummaryDto = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingServings: number;
  pickupDeadline: string | null;
  charityId: string;
  charityName: string;
  volunteerId: string;
  volunteerName: string;
  status: DeliveryStatus;
  deliveredServings: number;
  failureReason: string | null;
  updatedAt: string;
  claimedAt: string;
  assignedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  pickupAddress: string | null;
  charityLat: number | null;
  charityLng: number | null;
};

export type UnassignedClaimDto = {
  listingId: string;
  title: string;
  servings: number;
  pickupDeadline: string;
  charityId: string;
  charityName: string;
};

export type VolunteerOptionDto = {
  id: string;
  name: string;
  email: string;
};

export type ImpactMetricsDto = {
  totalListings: number;
  activeListings: number;
  claimedListings: number;
  deliveredListings: number;
  totalDeliveredServings: number;
  verifiedCharities: number;
  pendingCharities: number;
};

export type AdminDeliveryOverviewDto = {
  impact: ImpactMetricsDto;
  unassignedClaims: UnassignedClaimDto[];
  volunteers: VolunteerOptionDto[];
  deliveries: DeliverySummaryDto[];
};

type LeanDelivery = {
  _id: Types.ObjectId;
  listingId: Types.ObjectId;
  charityId: Types.ObjectId;
  volunteerId: Types.ObjectId;
  status: DeliveryStatus;
  deliveredServings: number;
  pickupCode?: string;
  codeAttempts?: number;
  failReason?: string | null;
  pickedUpAt?: Date | null;
  deliveredAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

async function hydrateDeliveries(docs: LeanDelivery[]): Promise<DeliverySummaryDto[]> {
  if (docs.length === 0) return [];
  const listingIds = [...new Set(docs.map((d) => d.listingId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  await ensureAssignedPickupCodes(listingIds);
  const charityIds = [...new Set(docs.map((d) => d.charityId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  const volunteerIds = [...new Set(docs.map((d) => d.volunteerId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );

  const [listings, charities, volunteers] = await Promise.all([
    ListingModel.find({ _id: { $in: listingIds } })
      .select("title servings pickupDeadline lat lng address claimedAt")
      .lean<Array<{ _id: Types.ObjectId; title: string; servings: number; pickupDeadline: Date; lat: number; lng: number; address?: string | null; claimedAt?: Date | null }>>(),
    OrganizationModel.find({ _id: { $in: charityIds } })
      .select("name lat lng")
      .lean<Array<{ _id: Types.ObjectId; name: string; lat: number; lng: number }>>(),
    UserModel.find({ _id: { $in: volunteerIds } })
      .select("name")
      .lean<Array<{ _id: Types.ObjectId; name: string }>>(),
  ]);

  const listingMap = new Map(listings.map((l) => [l._id.toString(), l]));
  const charityMap = new Map(charities.map((c) => [c._id.toString(), c]));
  const volunteerMap = new Map(volunteers.map((v) => [v._id.toString(), v.name]));

  return docs.map((doc) => {
    const listing = listingMap.get(doc.listingId.toString());
    const charity = charityMap.get(doc.charityId.toString());
    return {
      id: doc._id.toString(),
      listingId: doc.listingId.toString(),
      listingTitle: listing?.title ?? "Food listing",
      listingServings: listing?.servings ?? 0,
      pickupDeadline: listing?.pickupDeadline ? listing.pickupDeadline.toISOString() : null,
      charityId: doc.charityId.toString(),
      charityName: charity?.name ?? "Verified charity",
      volunteerId: doc.volunteerId.toString(),
      volunteerName: volunteerMap.get(doc.volunteerId.toString()) ?? "Volunteer",
      status: doc.status,
      deliveredServings: doc.deliveredServings,
      failureReason: doc.failReason ?? null,
      updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
      claimedAt: listing?.claimedAt?.toISOString() ?? (doc.createdAt ?? doc.updatedAt ?? new Date()).toISOString(),
      assignedAt: (doc.createdAt ?? doc.updatedAt ?? new Date()).toISOString(),
      pickedUpAt: doc.pickedUpAt?.toISOString() ?? null,
      deliveredAt: doc.deliveredAt?.toISOString() ?? null,
      pickupLat: listing?.lat ?? null,
      pickupLng: listing?.lng ?? null,
      pickupAddress: listing?.address ?? null,
      charityLat: charity?.lat ?? null,
      charityLng: charity?.lng ?? null,
    };
  });
}

export async function listVolunteerDeliveries(volunteerId: string): Promise<DeliverySummaryDto[]> {
  if (!Types.ObjectId.isValid(volunteerId)) return [];
  await connectToDatabase();
  const docs = await DeliveryModel.find({ volunteerId: new Types.ObjectId(volunteerId) })
    .sort({ updatedAt: -1 })
    .lean<LeanDelivery[]>();
  return hydrateDeliveries(docs);
}

export async function getImpactMetrics(now: Date = new Date()): Promise<ImpactMetricsDto> {
  await connectToDatabase();
  const [
    totalListings,
    activeListings,
    claimedListings,
    deliveredListings,
    deliveredTotals,
    verifiedCharities,
    pendingCharities,
  ] = await Promise.all([
    ListingModel.countDocuments({}),
    ListingModel.countDocuments({
      status: "available",
      expiresAt: { $gt: now },
      pickupDeadline: { $gt: now },
    }),
    ListingModel.countDocuments({ status: { $in: ["claimed", "picked_up"] } }),
    ListingModel.countDocuments({ status: "delivered" }),
    DeliveryModel.aggregate<{ total: number }>([
      { $match: { status: "delivered" } },
      { $group: { _id: null, total: { $sum: "$deliveredServings" } } },
    ]),
    OrganizationModel.countDocuments({ type: "charity", verified: true }),
    OrganizationModel.countDocuments({ type: "charity", verified: false }),
  ]);

  return {
    totalListings,
    activeListings,
    claimedListings,
    deliveredListings,
    totalDeliveredServings: deliveredTotals[0]?.total ?? 0,
    verifiedCharities,
    pendingCharities,
  };
}

export async function getAdminDeliveryOverview(): Promise<AdminDeliveryOverviewDto> {
  await connectToDatabase();
  const [impact, claimedListings, existingDeliveries, volunteers] = await Promise.all([
    getImpactMetrics(),
    ListingModel.find({ status: "claimed", claimedBy: { $ne: null } })
      .select("title servings pickupDeadline claimedBy")
      .sort({ claimedAt: -1 })
      .lean<
        Array<{
          _id: Types.ObjectId;
          title: string;
          servings: number;
          pickupDeadline: Date;
          claimedBy: Types.ObjectId;
        }>
      >(),
    DeliveryModel.find({}).sort({ updatedAt: -1 }).lean<LeanDelivery[]>(),
    UserModel.find({ role: "volunteer" })
      .select("name email")
      .sort({ name: 1 })
      .lean<Array<{ _id: Types.ObjectId; name: string; email: string }>>(),
  ]);

  const assignedListingIds = new Set(existingDeliveries.map((d) => d.listingId.toString()));
  const unassignedRaw = claimedListings.filter((l) => !assignedListingIds.has(l._id.toString()));

  const charityIds = [...new Set(unassignedRaw.map((l) => l.claimedBy.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  const charities = charityIds.length
    ? await OrganizationModel.find({ _id: { $in: charityIds } })
        .select("name")
        .lean<Array<{ _id: Types.ObjectId; name: string }>>()
    : [];
  const charityMap = new Map(charities.map((c) => [c._id.toString(), c.name]));

  const unassignedClaims: UnassignedClaimDto[] = unassignedRaw.map((l) => ({
    listingId: l._id.toString(),
    title: l.title,
    servings: l.servings,
    pickupDeadline: l.pickupDeadline.toISOString(),
    charityId: l.claimedBy.toString(),
    charityName: charityMap.get(l.claimedBy.toString()) ?? "Verified charity",
  }));

  const deliveries = await hydrateDeliveries(existingDeliveries);

  return {
    impact,
    unassignedClaims,
    volunteers: volunteers.map((v) => ({ id: v._id.toString(), name: v.name, email: v.email })),
    deliveries,
  };
}

export async function assignVolunteerToListing(
  listingId: string,
  volunteerId: string,
): Promise<
  | { ok: true; delivery: DeliverySummaryDto }
  | { ok: false; status: 400 | 404 | 409; error: string }
> {
  if (!Types.ObjectId.isValid(listingId) || !Types.ObjectId.isValid(volunteerId)) {
    return { ok: false, status: 400, error: "Valid listing and volunteer IDs are required." };
  }

  await connectToDatabase();
  const [listing, volunteer, existingDelivery] = await Promise.all([
    ListingModel.findById(listingId)
      .select("status claimedBy +pickupCode")
      .lean<{ status: ListingStatus; claimedBy?: Types.ObjectId | null; pickupCode?: string } | null>(),
    UserModel.findOne({ _id: new Types.ObjectId(volunteerId), role: "volunteer" })
      .select("_id")
      .lean(),
    DeliveryModel.findOne({ listingId: new Types.ObjectId(listingId) })
      .select("_id status")
      .lean<{ _id: Types.ObjectId; status: DeliveryStatus } | null>(),
  ]);

  if (!listing) return { ok: false, status: 404, error: "Listing not found." };
  if (listing.status !== "claimed" || !listing.claimedBy) {
    return { ok: false, status: 409, error: "Only claimed listings can be assigned to a volunteer." };
  }
  if (!volunteer) return { ok: false, status: 404, error: "Volunteer account not found." };
  if (existingDelivery && existingDelivery.status !== "assigned") {
    return { ok: false, status: 409, error: "A volunteer cannot be reassigned after pickup." };
  }

  let pickupCode = listing.pickupCode;
  if (!pickupCode) {
    const generatedCode = generatePickupCode();
    const updatedListing = await ListingModel.findOneAndUpdate(
      { _id: new Types.ObjectId(listingId), status: "claimed", pickupCode: { $exists: false } },
      { $set: { pickupCode: generatedCode } },
      { returnDocument: "after" },
    ).select("+pickupCode").lean<{ pickupCode?: string } | null>();
    if (updatedListing?.pickupCode) {
      pickupCode = updatedListing.pickupCode;
    } else {
      const currentListing = await ListingModel.findById(listingId)
        .select("+pickupCode")
        .lean<{ pickupCode?: string } | null>();
      pickupCode = currentListing?.pickupCode;
    }
  }
  if (!pickupCode) {
    return { ok: false, status: 409, error: "Could not create a pickup code. Please try again." };
  }

  let created;
  try {
    if (existingDelivery) {
      created = await DeliveryModel.findOneAndUpdate(
        { _id: existingDelivery._id, status: "assigned" },
        {
          $set: {
            volunteerId: new Types.ObjectId(volunteerId),
            pickupCode,
            codeAttempts: 0,
          },
        },
        { returnDocument: "after", runValidators: true },
      );
      if (!created) {
        return { ok: false, status: 409, error: "The assignment changed. Please refresh." };
      }
    } else {
      created = await DeliveryModel.create({
        listingId: new Types.ObjectId(listingId),
        charityId: listing.claimedBy,
        volunteerId: new Types.ObjectId(volunteerId),
        status: "assigned",
        deliveredServings: 0,
        pickupCode,
      });
    }
  } catch (error) {
    // The unique index on `listingId` closes the check-then-create race above.
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return { ok: false, status: 409, error: "A volunteer is already assigned to this listing." };
    }
    throw error;
  }

  const [hydrated] = await hydrateDeliveries([created.toObject() as LeanDelivery]);
  const charityUserIds = await getOrganizationUserIds(listing.claimedBy);
  await createUserNotifications(
    [volunteerId, ...charityUserIds],
    {
      type: "volunteer_assigned",
      listingId,
      title: "Volunteer assigned",
      message: `A volunteer has been assigned to ${hydrated.listingTitle}.`,
    },
  );
  return { ok: true, delivery: hydrated };
}

export async function resetDeliveryPickupCode(
  deliveryId: string,
): Promise<{ ok: true } | { ok: false; status: 404 | 409; error: string }> {
  if (!Types.ObjectId.isValid(deliveryId)) {
    return { ok: false, status: 404, error: "Delivery not found." };
  }

  const database = await connectToDatabase();
  const session = await database.startSession();
  class ResetAbort extends Error {
    constructor(
      readonly status: 404 | 409,
      message: string,
    ) {
      super(message);
    }
  }

  try {
    await session.withTransaction(async () => {
      const delivery = await DeliveryModel.findOne({
        _id: new Types.ObjectId(deliveryId),
        status: "assigned",
      })
        .session(session)
        .lean<{ _id: Types.ObjectId; listingId: Types.ObjectId } | null>();
      if (!delivery) {
        throw new ResetAbort(409, "Pickup codes can only be reset before handover.");
      }

      const code = generatePickupCode();
      const listing = await ListingModel.updateOne(
        { _id: delivery.listingId, status: "claimed" },
        { $set: { pickupCode: code } },
        { session },
      );
      if (listing.matchedCount !== 1) {
        throw new ResetAbort(409, "The listing is no longer awaiting pickup.");
      }

      const updated = await DeliveryModel.updateOne(
        { _id: delivery._id, status: "assigned" },
        { $set: { pickupCode: code, codeAttempts: 0 } },
        { session },
      );
      if (updated.matchedCount !== 1) {
        throw new ResetAbort(409, "The assignment changed before its code could be reset.");
      }
    });
  } catch (error) {
    if (error instanceof ResetAbort) {
      return { ok: false, status: error.status, error: error.message };
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return { ok: true };
}

export async function updateDeliveryStatus(
  deliveryId: string,
  volunteerId: string,
  nextStatus: "picked_up" | "delivered" | "failed",
  deliveredServings?: number,
  pickupCode?: string,
  failureReason?: string,
): Promise<
  | { ok: true; delivery: DeliverySummaryDto }
  | { ok: false; status: 400 | 404 | 409; error: string }
> {
  if (!Types.ObjectId.isValid(deliveryId) || !Types.ObjectId.isValid(volunteerId)) {
    return { ok: false, status: 404, error: "Delivery not found." };
  }

  await connectToDatabase();
  const delivery = await DeliveryModel.findOne({
    _id: new Types.ObjectId(deliveryId),
    volunteerId: new Types.ObjectId(volunteerId),
  })
    .select("+pickupCode")
    .lean<LeanDelivery | null>();

  if (!delivery) {
    return { ok: false, status: 404, error: "Delivery not found." };
  }

  if (nextStatus === "picked_up" && (delivery.codeAttempts ?? 0) >= 5) {
    return { ok: false, status: 409, error: "The pickup code is locked. Ask an admin to reset it." };
  }

  if (!canTransitionDeliveryStatus(delivery.status, nextStatus)) {
    return {
      ok: false,
      status: 409,
      error: `Cannot move delivery from ${delivery.status} to ${nextStatus}.`,
    };
  }

  const listing = await ListingModel.findById(delivery.listingId)
    .select("donorId servings expiresAt pickupDeadline claimedBy")
    .lean<{
      donorId: Types.ObjectId;
      servings: number;
      expiresAt: Date;
      pickupDeadline: Date;
      claimedBy?: Types.ObjectId | null;
    } | null>();
  if (!listing) {
    return { ok: false, status: 404, error: "Listing not found." };
  }

  if (nextStatus === "picked_up") {
    const now = new Date();
    if (listing.expiresAt.getTime() <= now.getTime() || listing.pickupDeadline.getTime() <= now.getTime()) {
      return { ok: false, status: 409, error: "Expired food or a passed pickup deadline cannot be collected." };
    }

    if (!isPickupCodeValid(delivery.pickupCode, pickupCode ?? "")) {
      const attempt = await DeliveryModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(deliveryId),
          volunteerId: new Types.ObjectId(volunteerId),
          status: "assigned",
          $or: [{ codeAttempts: { $lt: 5 } }, { codeAttempts: { $exists: false } }],
        },
        { $inc: { codeAttempts: 1 } },
        { returnDocument: "after" },
      ).select("codeAttempts").lean<{ codeAttempts: number } | null>();
      if (!attempt) {
        return { ok: false, status: 409, error: "The pickup code is locked. Ask an admin to reset it." };
      }
      if (attempt.codeAttempts >= 5) {
        return { ok: false, status: 409, error: "Too many incorrect attempts. Ask an admin to reset the pickup code." };
      }
      return { ok: false, status: 400, error: "The pickup code is incorrect." };
    }
  }

  const trimmedFailureReason = failureReason?.trim();
  if (nextStatus === "failed" && !trimmedFailureReason) {
    return { ok: false, status: 400, error: "A reason is required when delivery fails." };
  }

  let finalServings = delivery.deliveredServings;
  if (nextStatus === "delivered") {
    const resolved = resolveDeliveredServings(listing.servings, deliveredServings);
    if (!resolved.ok) {
      return { ok: false, status: 400, error: resolved.error };
    }
    finalServings = resolved.servings;
  }

  const database = await connectToDatabase();
  const session = await database.startSession();
  let updated: LeanDelivery | null = null;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const next = await DeliveryModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(deliveryId),
          volunteerId: new Types.ObjectId(volunteerId),
          status: delivery.status,
          ...(nextStatus === "picked_up"
            ? { $or: [{ codeAttempts: { $lt: 5 } }, { codeAttempts: { $exists: false } }] }
            : {}),
        },
        {
          $set: {
            status: nextStatus,
            ...(nextStatus === "picked_up" ? { pickedUpAt: now } : {}),
            ...(nextStatus === "delivered" ? { deliveredAt: now, deliveredServings: finalServings } : {}),
            ...(nextStatus === "failed" ? { failedAt: now, failReason: trimmedFailureReason } : {}),
          },
          ...(nextStatus === "picked_up" ? { $unset: { pickupCode: 1 } } : {}),
        },
        { returnDocument: "after", session },
      ).lean<LeanDelivery | null>();

      if (!next) {
        throw new Error("Delivery status changed concurrently. Please refresh.");
      }

      updated = next;
      if (nextStatus === "picked_up" || nextStatus === "delivered" || (nextStatus === "failed" && delivery.status === "assigned")) {
        const listingUpdate = await ListingModel.updateOne(
          {
            _id: delivery.listingId,
            ...(nextStatus === "picked_up"
              ? { status: "claimed", expiresAt: { $gt: now }, pickupDeadline: { $gt: now } }
              : nextStatus === "delivered"
                ? { status: "picked_up" }
                : { status: "claimed" }),
          },
          {
            $set: {
              status: nextStatus === "failed" ? "cancelled" : nextStatus,
            },
          },
          { session },
        );
        if (listingUpdate.matchedCount !== 1) {
          throw new Error("Listing status changed or pickup time expired. Please refresh.");
        }
      }

      if ((nextStatus === "delivered" || nextStatus === "failed") && listing.claimedBy) {
        const released = await OrganizationModel.updateOne(
          { _id: listing.claimedBy },
          [{
            $set: {
              reservedServings: {
                $max: [
                  0,
                  { $subtract: [{ $ifNull: ["$reservedServings", 0] }, listing.servings] },
                ],
              },
            },
          }],
          { session },
        );
        if (released.matchedCount !== 1) {
          throw new Error("The charity organization no longer exists.");
        }
      }
    });
  } finally {
    await session.endSession();
  }

  if (!updated) {
    return { ok: false, status: 409, error: "Delivery status changed concurrently. Please refresh." };
  }

  const [hydrated] = await hydrateDeliveries([updated]);
  const charityUserIds = await getOrganizationUserIds(delivery.charityId);
  const adminUserIds = nextStatus === "failed" ? await getUserIdsByRole("admin") : [];
  const notificationType: NotificationType = ({
    picked_up: "delivery_picked_up",
    delivered: "delivery_delivered",
    failed: "delivery_failed",
  } as const)[nextStatus];
  await createUserNotifications(
    [listing.donorId.toString(), ...charityUserIds, ...adminUserIds],
    {
      type: notificationType,
      listingId: delivery.listingId.toString(),
      title:
        nextStatus === "picked_up"
          ? "Food picked up"
          : nextStatus === "delivered"
            ? "Food delivered"
            : "Delivery failed",
      message:
        nextStatus === "failed"
          ? `${hydrated.listingTitle} could not be delivered: ${trimmedFailureReason}`
          : `${hydrated.listingTitle} was ${nextStatus === "picked_up" ? "picked up" : "delivered"}.`,
    },
  );
  return { ok: true, delivery: hydrated };
}
