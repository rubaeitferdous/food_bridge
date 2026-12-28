import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import type { ValidatedListingInput } from "@/lib/validators/listing";
import { ListingModel, type ListingStatus } from "@/models/listing";

export type EffectiveListingStatus = ListingStatus | "expired";

export type DonorListingDto = {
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
  effectiveStatus: EffectiveListingStatus;
  createdAt: string;
  updatedAt: string;
};

type LeanListing = {
  _id: Types.ObjectId;
  donorId: Types.ObjectId;
  title: string;
  description?: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
  status: ListingStatus;
  createdAt?: Date;
  updatedAt?: Date;
};

function toDonorListingDto(doc: LeanListing, now: Date): DonorListingDto {
  const isExpired = doc.status === "available" && doc.expiresAt.getTime() <= now.getTime();
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description ?? "",
    category: doc.category,
    servings: doc.servings,
    expiresAt: doc.expiresAt.toISOString(),
    pickupDeadline: doc.pickupDeadline.toISOString(),
    lat: doc.lat,
    lng: doc.lng,
    status: doc.status,
    effectiveStatus: isExpired ? "expired" : doc.status,
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

export async function listDonorListings(donorId: string): Promise<DonorListingDto[]> {
  if (!Types.ObjectId.isValid(donorId)) return [];
  await connectToDatabase();
  const docs = await ListingModel.find({ donorId: new Types.ObjectId(donorId) })
    .sort({ createdAt: -1 })
    .lean<LeanListing[]>();
  const now = new Date();
  return docs.map((doc) => toDonorListingDto(doc, now));
}

export async function getDonorListingById(
  donorId: string,
  listingId: string,
): Promise<DonorListingDto | null> {
  if (!Types.ObjectId.isValid(donorId) || !Types.ObjectId.isValid(listingId)) return null;
  await connectToDatabase();
  const doc = await ListingModel.findOne({
    _id: new Types.ObjectId(listingId),
    donorId: new Types.ObjectId(donorId),
  }).lean<LeanListing | null>();
  if (!doc) return null;
  return toDonorListingDto(doc, new Date());
}

export async function createDonorListing(
  donorId: string,
  input: ValidatedListingInput,
): Promise<DonorListingDto> {
  if (!Types.ObjectId.isValid(donorId)) {
    throw new Error("Invalid donor account ID.");
  }
  await connectToDatabase();
  const created = await ListingModel.create({
    donorId: new Types.ObjectId(donorId),
    title: input.title,
    description: input.description,
    category: input.category,
    servings: input.servings,
    expiresAt: input.expiresAt,
    pickupDeadline: input.pickupDeadline,
    lat: input.lat,
    lng: input.lng,
    status: input.status,
    claimedBy: null,
    claimedAt: null,
  });
  return toDonorListingDto(created.toObject() as LeanListing, new Date());
}

export async function updateDonorListing(
  donorId: string,
  listingId: string,
  input: ValidatedListingInput,
): Promise<
  | { ok: true; listing: DonorListingDto }
  | { ok: false; reason: "not_found" | "not_editable" }
> {
  if (!Types.ObjectId.isValid(donorId) || !Types.ObjectId.isValid(listingId)) {
    return { ok: false, reason: "not_found" };
  }
  await connectToDatabase();

  const existing = await ListingModel.findOne({
    _id: new Types.ObjectId(listingId),
    donorId: new Types.ObjectId(donorId),
  }).select("status").lean<{ status: ListingStatus } | null>();

  if (!existing) return { ok: false, reason: "not_found" };
  if (existing.status !== "draft" && existing.status !== "available") {
    return { ok: false, reason: "not_editable" };
  }

  const updated = await ListingModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(listingId),
      donorId: new Types.ObjectId(donorId),
      status: { $in: ["draft", "available"] },
    },
    {
      $set: {
        title: input.title,
        description: input.description,
        category: input.category,
        servings: input.servings,
        expiresAt: input.expiresAt,
        pickupDeadline: input.pickupDeadline,
        lat: input.lat,
        lng: input.lng,
        status: input.status,
      },
    },
    { returnDocument: "after", runValidators: true },
  ).lean<LeanListing | null>();

  if (!updated) return { ok: false, reason: "not_editable" };
  return { ok: true, listing: toDonorListingDto(updated, new Date()) };
}
