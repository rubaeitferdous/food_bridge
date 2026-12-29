import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { resolveDeliveredServings } from "@/lib/delivery-rules";
import { canTransitionDeliveryStatus } from "@/lib/matching";
import { generatePickupCode, isPickupCodeValid } from "@/lib/pickup-code";
import { ensureAssignedPickupCodes } from "@/lib/services/pickup-codes";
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
  updatedAt: string;
  claimedAt: string;
  assignedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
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
      .select("title servings pickupDeadline lat lng claimedAt")
      .lean<Array<{ _id: Types.ObjectId; title: string; servings: number; pickupDeadline: Date; lat: number; lng: number; claimedAt?: Date | null }>>(),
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
      updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
      claimedAt: listing?.claimedAt?.toISOString() ?? (doc.createdAt ?? doc.updatedAt ?? new Date()).toISOString(),
      assignedAt: (doc.createdAt ?? doc.updatedAt ?? new Date()).toISOString(),
      pickedUpAt: doc.pickedUpAt?.toISOString() ?? null,
      deliveredAt: doc.deliveredAt?.toISOString() ?? null,
      pickupLat: listing?.lat ?? null,
      pickupLng: listing?.lng ?? null,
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
    ListingModel.countDocuments({ status: "available", expiresAt: { $gt: now } }),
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
      .select("status claimedBy")
      .lean<{ status: ListingStatus; claimedBy?: Types.ObjectId | null } | null>(),
    UserModel.findOne({ _id: new Types.ObjectId(volunteerId), role: "volunteer" })
      .select("_id")
      .lean(),
    DeliveryModel.findOne({ listingId: new Types.ObjectId(listingId) }).select("_id").lean(),
  ]);

  if (!listing) return { ok: false, status: 404, error: "Listing not found." };
  if (listing.status !== "claimed" || !listing.claimedBy) {
    return { ok: false, status: 409, error: "Only claimed listings can be assigned to a volunteer." };
  }
  if (!volunteer) return { ok: false, status: 404, error: "Volunteer account not found." };
  if (existingDelivery) {
    return { ok: false, status: 409, error: "A volunteer is already assigned to this listing." };
  }

  let created;
  try {
    created = await DeliveryModel.create({
      listingId: new Types.ObjectId(listingId),
      charityId: listing.claimedBy,
      volunteerId: new Types.ObjectId(volunteerId),
      status: "assigned",
      deliveredServings: 0,
      pickupCode: generatePickupCode(),
    });
  } catch (error) {
    // The unique index on `listingId` closes the check-then-create race above.
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return { ok: false, status: 409, error: "A volunteer is already assigned to this listing." };
    }
    throw error;
  }

  const [hydrated] = await hydrateDeliveries([created.toObject() as LeanDelivery]);
  return { ok: true, delivery: hydrated };
}

export async function updateDeliveryStatus(
  deliveryId: string,
  volunteerId: string,
  nextStatus: "picked_up" | "delivered",
  deliveredServings?: number,
  pickupCode?: string,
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

  if (!canTransitionDeliveryStatus(delivery.status, nextStatus)) {
    return {
      ok: false,
      status: 409,
      error: `Cannot move delivery from ${delivery.status} to ${nextStatus}.`,
    };
  }

  if (nextStatus === "picked_up" && !isPickupCodeValid(delivery.pickupCode, pickupCode ?? "")) {
    return { ok: false, status: 400, error: "Enter the six-digit pickup code from the donor." };
  }

  let finalServings = delivery.deliveredServings;
  if (nextStatus === "delivered") {
    const listing = await ListingModel.findById(delivery.listingId)
      .select("servings")
      .lean<{ servings: number } | null>();
    const resolved = resolveDeliveredServings(listing?.servings ?? 0, deliveredServings);
    if (!resolved.ok) {
      return { ok: false, status: 400, error: resolved.error };
    }
    finalServings = resolved.servings;
  }

  const updated = await DeliveryModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(deliveryId),
      volunteerId: new Types.ObjectId(volunteerId),
      status: delivery.status,
    },
    {
      $set: {
        status: nextStatus,
        ...(nextStatus === "picked_up" ? { pickedUpAt: new Date() } : {}),
        ...(nextStatus === "delivered" ? { deliveredAt: new Date() } : {}),
        ...(nextStatus === "delivered" ? { deliveredServings: finalServings } : {}),
      },
      ...(nextStatus === "picked_up" ? { $unset: { pickupCode: 1 } } : {}),
    },
    { returnDocument: "after" },
  ).lean<LeanDelivery | null>();

  if (!updated) {
    return { ok: false, status: 409, error: "Delivery status changed concurrently. Please refresh." };
  }

  await ListingModel.findByIdAndUpdate(delivery.listingId, {
    $set: { status: nextStatus },
  });

  const [hydrated] = await hydrateDeliveries([updated]);
  return { ok: true, delivery: hydrated };
}
