import "server-only";

import { Types } from "mongoose";
import { evaluateClaimEligibility } from "@/lib/claim-rules";
import { connectToDatabase } from "@/lib/db";
import { approximateCoordinates, calculateDistanceKm } from "@/lib/geo";
import { ListingModel, type ListingStatus } from "@/models/listing";
import { OrganizationModel, type OrganizationType } from "@/models/organization";
import { UserModel } from "@/models/user";

export type CharityOrganizationDto = {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  verified: boolean;
  capacity: number;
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
  capacity: number;
  lat: number;
  lng: number;
  pickupLeadMinutes: number;
};

type LeanListing = {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
  status: ListingStatus;
  claimedAt?: Date | null;
  createdAt?: Date;
};

function toOrgDto(org: LeanOrg): CharityOrganizationDto {
  return {
    id: org._id.toString(),
    name: org.name,
    slug: org.slug,
    type: org.type,
    verified: org.verified,
    capacity: org.capacity,
    lat: org.lat,
    lng: org.lng,
    pickupLeadMinutes: org.pickupLeadMinutes,
  };
}

function toAvailableListingDto(
  listing: LeanListing,
  org: Pick<LeanOrg, "lat" | "lng"> | null,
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

  return listings.map((listing) => toAvailableListingDto(listing, null));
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

  await connectToDatabase();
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
  const current = await ListingModel.findById(listingId)
    .select("status servings expiresAt")
    .lean<{ status: ListingStatus; servings: number; expiresAt: Date } | null>();

  if (!current) {
    return { ok: false, status: 404, error: "Listing not found." };
  }

  const eligibility = evaluateClaimEligibility(org, current, now);
  if (!eligibility.eligible) {
    return { ok: false, status: eligibility.status, error: eligibility.error };
  }

  const claimed = await ListingModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(listingId),
      status: "available",
      expiresAt: { $gt: new Date() },
      servings: { $lte: org.capacity },
    },
    {
      $set: {
        status: "claimed",
        claimedBy: new Types.ObjectId(org.id),
        claimedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  ).lean<LeanListing | null>();

  if (!claimed) {
    return {
      ok: false,
      status: 409,
      error: "This listing is no longer available to claim.",
    };
  }

  return { ok: true, listing: toAvailableListingDto(claimed, org) };
}
