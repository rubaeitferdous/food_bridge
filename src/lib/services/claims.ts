import "server-only";

import { Types } from "mongoose";
import { evaluateClaimEligibility } from "@/lib/claim-rules";
import { connectToDatabase } from "@/lib/db";
import { approximateCoordinates, calculateDistanceKm } from "@/lib/geo";
import { generatePickupCode } from "@/lib/pickup-code";
import { DeliveryModel } from "@/models/delivery";
import { ListingModel, type ListingStatus } from "@/models/listing";
import { OrganizationModel, type OrganizationType } from "@/models/organization";
import {
  createUserNotifications,
  getUserIdsByRole,
} from "@/lib/services/notifications";
import { UserModel } from "@/models/user";

export type CharityOrganizationDto = {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  verified: boolean;
  rejectReason: string | null;
  capacity: number;
  reservedServings: number;
  remainingCapacity: number;
  lat: number;
  lng: number;
  pickupLeadMinutes: number;
};

export type AvailableListingDto = {
  id: string;
  title: string;
  description: string;
  category: string;
  servings: number;
  expiresAt: string;
  pickupDeadline: string;
  lat: number;
  lng: number;
  area: string | null;
  address?: string | null;
  status: ListingStatus;
  distanceKm: number | null;
  claimedAt: string | null;
  createdAt: string;
};

export type RecentClaimDto = {
  id: string;
  title: string;
  claimedAt: string;
};

type LeanOrg = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  type: OrganizationType;
  verified: boolean;
  rejectReason?: string | null;
  capacity: number;
  reservedServings?: number;
  lat: number;
  lng: number;
  pickupLeadMinutes: number;
};

type LeanListing = {
  _id: Types.ObjectId;
  donorId?: Types.ObjectId;
  title: string;
  description?: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
  area?: string | null;
  address?: string | null;
  status: ListingStatus;
  claimedAt?: Date | null;
  createdAt?: Date;
  pickupCode?: string;
};

function toOrgDto(org: LeanOrg): CharityOrganizationDto {
  return {
    id: org._id.toString(),
    name: org.name,
    slug: org.slug,
    type: org.type,
    verified: org.verified,
    rejectReason: org.rejectReason ?? null,
    capacity: org.capacity,
    reservedServings: org.reservedServings ?? 0,
    remainingCapacity: Math.max(0, org.capacity - (org.reservedServings ?? 0)),
    lat: org.lat,
    lng: org.lng,
    pickupLeadMinutes: org.pickupLeadMinutes,
  };
}

function toAvailableListingDto(
  listing: LeanListing,
  org: Pick<LeanOrg, "lat" | "lng"> | null,
  includeExactAddress = false,
): AvailableListingDto {
  const approximateLocation = listing.status === "available";
  const coordinates = approximateLocation
    ? approximateCoordinates(listing.lat, listing.lng)
    : { lat: listing.lat, lng: listing.lng };
  return {
    id: listing._id.toString(),
    title: listing.title,
    description: listing.description ?? "",
    category: listing.category,
    servings: listing.servings,
    expiresAt: listing.expiresAt.toISOString(),
    pickupDeadline: listing.pickupDeadline.toISOString(),
    lat: coordinates.lat,
    lng: coordinates.lng,
    area: listing.area ?? null,
    ...(includeExactAddress ? { address: listing.address ?? null } : {}),
    status: listing.status,
    distanceKm: org ? calculateDistanceKm(org.lat, org.lng, listing.lat, listing.lng) : null,
    claimedAt: listing.claimedAt ? listing.claimedAt.toISOString() : null,
    createdAt: (listing.createdAt ?? new Date()).toISOString(),
  };
}

export async function getUserOrganization(userId: string): Promise<CharityOrganizationDto | null> {
  if (!Types.ObjectId.isValid(userId)) return null;
  await connectToDatabase();
  const user = await UserModel.findById(userId)
    .select("organizationId")
    .lean<{ organizationId?: Types.ObjectId | null } | null>();
  if (!user?.organizationId) return null;

  const org = await OrganizationModel.findById(user.organizationId).lean<LeanOrg | null>();
  return org ? toOrgDto(org) : null;
}

export async function listAvailableListingsForCharity(
  org: CharityOrganizationDto | null,
  now: Date = new Date(),
): Promise<AvailableListingDto[]> {
  await connectToDatabase();
  const listings = await ListingModel.find({
    status: "available",
    expiresAt: { $gt: now },
    pickupDeadline: { $gt: now },
  })
    .sort({ expiresAt: 1 })
    .lean<LeanListing[]>();

  return listings.map((listing) => toAvailableListingDto(listing, org));
}

export async function listRecentClaims(now: Date = new Date()): Promise<RecentClaimDto[]> {
  await connectToDatabase();
  const claimedSince = new Date(now.getTime() - 15 * 60 * 1000);
  const listings = await ListingModel.find({
    status: { $in: ["claimed", "picked_up"] },
    claimedAt: { $gte: claimedSince },
  })
    .select("title claimedAt")
    .sort({ claimedAt: -1 })
    .limit(20)
    .lean<Array<{ _id: Types.ObjectId; title: string; claimedAt?: Date | null }>>();

  return listings.map((listing) => ({
    id: listing._id.toString(),
    title: listing.title,
    claimedAt: (listing.claimedAt ?? now).toISOString(),
  }));
}

export async function listCharityClaims(
  organizationId: string,
): Promise<AvailableListingDto[]> {
  if (!Types.ObjectId.isValid(organizationId)) return [];
  await connectToDatabase();
  const listings = await ListingModel.find({
    claimedBy: new Types.ObjectId(organizationId),
  })
    .sort({ claimedAt: -1 })
    .lean<LeanListing[]>();

  return listings.map((listing) => toAvailableListingDto(listing, null, true));
}

export type ClaimResult =
  | { ok: true; listing: AvailableListingDto }
  | { ok: false; status: 403 | 404 | 409; error: string };

export async function claimListingAtomically(
  listingId: string,
  userId: string,
): Promise<ClaimResult> {
  if (!Types.ObjectId.isValid(listingId)) {
    return { ok: false, status: 404, error: "Listing not found." };
  }

  const database = await connectToDatabase();
  const org = await getUserOrganization(userId);
  if (!org) {
    return {
      ok: false,
      status: 403,
      error: "Link a charity organization before claiming food.",
    };
  }
  if (org.type !== "charity") {
    return {
      ok: false,
      status: 403,
      error: "Only charity organizations can claim food listings.",
    };
  }
  if (!org.verified) {
    return {
      ok: false,
      status: 403,
      error: "Only verified charities can claim food listings.",
    };
  }

  const now = new Date();
  const session = await database.startSession();
  let transactionResult: LeanListing | undefined;

  class ClaimAbort extends Error {
    constructor(
      readonly status: 403 | 404 | 409,
      message: string,
    ) {
      super(message);
    }
  }

  try {
    transactionResult = await session.withTransaction(async () => {
      const current = await ListingModel.findById(listingId)
        .select("status servings expiresAt pickupDeadline")
        .session(session)
        .lean<{
          status: ListingStatus;
          servings: number;
          expiresAt: Date;
          pickupDeadline: Date;
        } | null>();
      if (!current) {
        throw new ClaimAbort(404, "Listing not found.");
      }

      const organization = await OrganizationModel.findOne({
        _id: new Types.ObjectId(org.id),
        type: "charity",
        verified: true,
      })
        .session(session)
        .lean<LeanOrg | null>();
      if (!organization) {
        throw new ClaimAbort(409, "Your charity is no longer verified.");
      }

      const eligibility = evaluateClaimEligibility(
        { ...organization, reservedServings: organization.reservedServings ?? 0 },
        current,
        now,
      );
      if (!eligibility.eligible) {
        throw new ClaimAbort(eligibility.status, eligibility.error);
      }

      const claimedListing = await ListingModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(listingId),
          status: "available",
          expiresAt: { $gt: now },
          pickupDeadline: { $gt: now },
          servings: current.servings,
        },
        {
          $set: {
            status: "claimed",
            claimedBy: new Types.ObjectId(org.id),
            claimedAt: now,
            pickupCode: generatePickupCode(),
          },
        },
        { returnDocument: "after", session, runValidators: true },
      )
        .select("+pickupCode")
        .lean<LeanListing | null>();

      if (!claimedListing) {
        throw new ClaimAbort(409, "This listing is no longer available to claim.");
      }

      const reservation = await OrganizationModel.findOneAndUpdate(
        {
          _id: organization._id,
          type: "charity",
          verified: true,
          $expr: {
            $lte: [
              { $add: [{ $ifNull: ["$reservedServings", 0] }, current.servings] },
              "$capacity",
            ],
          },
        },
        { $inc: { reservedServings: current.servings } },
        { returnDocument: "after", session },
      ).lean();

      if (!reservation) {
        throw new ClaimAbort(
          409,
          "Your organization does not have enough unreserved capacity for this listing.",
        );
      }

      return claimedListing;
    });
  } catch (error) {
    if (error instanceof ClaimAbort) {
      return { ok: false, status: error.status, error: error.message };
    }
    throw error;
  } finally {
    await session.endSession();
  }

  const claimed = transactionResult;
  if (!claimed) {
    return {
      ok: false,
      status: 409,
      error: "The claim could not be completed.",
    };
  }

  const adminIds = await getUserIdsByRole("admin");
  await createUserNotifications(
    [...adminIds, ...(claimed.donorId ? [claimed.donorId.toString()] : [])],
    {
      type: "listing_claimed",
      listingId: claimed._id.toString(),
      title: "Food listing claimed",
      message: `${claimed.title} was claimed by a verified charity.`,
    },
  );
  return { ok: true, listing: toAvailableListingDto(claimed, org, true) };
}

export async function cancelListingClaim(
  listingId: string,
  userId: string,
  isAdmin: boolean,
): Promise<{ ok: true } | { ok: false; status: 404 | 409; error: string }> {
  if (!Types.ObjectId.isValid(listingId) || !Types.ObjectId.isValid(userId)) {
    return { ok: false, status: 404, error: "Claim not found." };
  }

  const database = await connectToDatabase();
  const organization = isAdmin ? null : await getUserOrganization(userId);
  if (!isAdmin && (!organization || organization.type !== "charity")) {
    return { ok: false, status: 404, error: "Claim not found." };
  }

  const [donor, assignedDelivery] = await Promise.all([
    ListingModel.findById(listingId).select("donorId").lean<{ donorId: Types.ObjectId } | null>(),
    DeliveryModel.findOne({ listingId: new Types.ObjectId(listingId), status: "assigned" })
      .select("volunteerId")
      .lean<{ volunteerId: Types.ObjectId } | null>(),
  ]);
  const session = await database.startSession();
  class CancellationAbort extends Error {
    constructor(
      readonly status: 404 | 409,
      message: string,
    ) {
      super(message);
    }
  }

  try {
    await session.withTransaction(async () => {
      const filter = {
        _id: new Types.ObjectId(listingId),
        status: "claimed" as const,
        ...(organization ? { claimedBy: new Types.ObjectId(organization.id) } : {}),
      };
      const listing = await ListingModel.findOne(filter)
        .select("claimedBy expiresAt pickupDeadline servings")
        .session(session)
        .lean<{
          claimedBy?: Types.ObjectId | null;
          expiresAt: Date;
          pickupDeadline: Date;
          servings: number;
        } | null>();
      if (!listing || !listing.claimedBy) {
        throw new CancellationAbort(404, "Claim not found.");
      }

      const existingDelivery = await DeliveryModel.findOne({
        listingId: new Types.ObjectId(listingId),
      })
        .session(session)
        .lean<{ _id: Types.ObjectId; status: string } | null>();
      if (existingDelivery && existingDelivery.status !== "assigned") {
        throw new CancellationAbort(409, "A claim cannot be cancelled after pickup.");
      }

      const now = new Date();
      const canRelist =
        listing.expiresAt.getTime() > now.getTime() &&
        listing.pickupDeadline.getTime() > now.getTime();
      const updated = await ListingModel.findOneAndUpdate(
        filter,
        {
          $set: {
            status: canRelist ? "available" : "cancelled",
            claimedBy: null,
            claimedAt: null,
          },
          $unset: { pickupCode: 1 },
        },
        { returnDocument: "after", session, runValidators: true },
      ).lean();
      if (!updated) {
        throw new CancellationAbort(409, "The claim changed before it could be cancelled.");
      }

      if (existingDelivery) {
        await DeliveryModel.deleteOne(
          { _id: existingDelivery._id, status: "assigned" },
          { session },
        );
      }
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
        throw new CancellationAbort(409, "The charity organization no longer exists.");
      }
    });
  } catch (error) {
    if (error instanceof CancellationAbort) {
      return { ok: false, status: error.status, error: error.message };
    }
    throw error;
  } finally {
    await session.endSession();
  }

  const adminIds = await getUserIdsByRole("admin");
  await createUserNotifications(
    [
      ...adminIds,
      ...(donor ? [donor.donorId.toString()] : []),
      ...(assignedDelivery ? [assignedDelivery.volunteerId.toString()] : []),
    ],
    {
      type: "claim_cancelled",
      listingId,
      title: "Food claim cancelled",
      message: "A claimed food listing was cancelled before pickup.",
    },
  );
  return { ok: true };
}
