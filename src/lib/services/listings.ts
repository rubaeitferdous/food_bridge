import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { calculateDistanceKm } from "@/lib/geo";
import { ensureAssignedPickupCodes } from "@/lib/services/pickup-codes";
import {
  createUserNotifications,
  getUserIdsByRole,
} from "@/lib/services/notifications";
import type { ValidatedListingInput } from "@/lib/validators/listing";
import { DeliveryModel } from "@/models/delivery";
import { ListingModel, type ListingStatus } from "@/models/listing";
import { OrganizationModel } from "@/models/organization";
import { UserModel } from "@/models/user";

export type EffectiveListingStatus = ListingStatus | "expired";

export type DonorListingDto = {
  id: string;
  title: string;
  description: string;
  category: string;
  servings: number;
  expiresAt: string | null;
  pickupDeadline: string | null;
  area: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  pickupCode: string | null;
  status: ListingStatus;
  effectiveStatus: EffectiveListingStatus;
  deliveredServings: number;
  createdAt: string;
  updatedAt: string;
};

type LeanListing = {
  _id: Types.ObjectId;
  donorId: Types.ObjectId;
  title?: string;
  description?: string;
  category?: string;
  servings?: number;
  expiresAt?: Date;
  pickupDeadline?: Date;
  area?: string | null;
  address?: string | null;
  lat?: number;
  lng?: number;
  status: ListingStatus;
  pickupCode?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

function toDonorListingDto(
  doc: LeanListing,
  now: Date,
  deliveredServings = 0,
  pickupCode: string | null = null,
): DonorListingDto {
  const isExpired =
    ["draft", "available", "claimed"].includes(doc.status) &&
    Boolean(doc.expiresAt && doc.expiresAt.getTime() <= now.getTime());
  return {
    id: doc._id.toString(),
    title: doc.title ?? "",
    description: doc.description ?? "",
    category: doc.category ?? "",
    servings: doc.servings ?? 0,
    expiresAt: doc.expiresAt?.toISOString() ?? null,
    pickupDeadline: doc.pickupDeadline?.toISOString() ?? null,
    area: doc.area ?? null,
    address: doc.address ?? null,
    lat: doc.lat ?? null,
    lng: doc.lng ?? null,
    pickupCode: doc.status === "claimed" || doc.status === "picked_up" ? pickupCode : null,
    status: doc.status,
    effectiveStatus: isExpired ? "expired" : doc.status,
    deliveredServings: doc.status === "delivered" ? deliveredServings : 0,
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

async function getDeliveredServingsByListing(
  listingIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (listingIds.length === 0) return new Map();
  const deliveries = await DeliveryModel.find({
    listingId: { $in: listingIds },
    status: "delivered",
  })
    .select("listingId deliveredServings")
    .lean<Array<{ listingId: Types.ObjectId; deliveredServings: number }>>();
  return new Map(deliveries.map((delivery) => [delivery.listingId.toString(), delivery.deliveredServings]));
}

async function getPickupCodesByListing(listingIds: Types.ObjectId[]): Promise<Map<string, string>> {
  if (listingIds.length === 0) return new Map();
  await ensureAssignedPickupCodes(listingIds);
  const deliveries = await DeliveryModel.find({ listingId: { $in: listingIds } })
    .select("listingId +pickupCode")
    .lean<Array<{ listingId: Types.ObjectId; pickupCode?: string }>>();
  return new Map(
    deliveries
      .filter((delivery): delivery is typeof delivery & { pickupCode: string } => Boolean(delivery.pickupCode))
      .map((delivery) => [delivery.listingId.toString(), delivery.pickupCode]),
  );
}

export async function listDonorListings(donorId: string): Promise<DonorListingDto[]> {
  if (!Types.ObjectId.isValid(donorId)) return [];
  await connectToDatabase();
  const docs = await ListingModel.find({ donorId: new Types.ObjectId(donorId) })
    .sort({ createdAt: -1 })
    .select("+pickupCode")
    .lean<LeanListing[]>();
  const now = new Date();
  const [delivered, pickupCodes] = await Promise.all([
    getDeliveredServingsByListing(docs.filter((doc) => doc.status === "delivered").map((doc) => doc._id)),
    getPickupCodesByListing(docs.map((doc) => doc._id)),
  ]);
  return docs.map((doc) =>
    toDonorListingDto(
      doc,
      now,
      delivered.get(doc._id.toString()) ?? 0,
      doc.pickupCode ?? pickupCodes.get(doc._id.toString()) ?? null,
    ),
  );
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
  }).select("+pickupCode").lean<LeanListing | null>();
  if (!doc) return null;
  const [delivered, pickupCodes] = await Promise.all([
    doc.status === "delivered" ? getDeliveredServingsByListing([doc._id]) : Promise.resolve(new Map<string, number>()),
    getPickupCodesByListing([doc._id]),
  ]);
  return toDonorListingDto(
    doc,
    new Date(),
    delivered.get(doc._id.toString()) ?? 0,
    doc.pickupCode ?? pickupCodes.get(doc._id.toString()) ?? null,
  );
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
    area: input.area,
    address: input.address,
    lat: input.lat,
    lng: input.lng,
    status: input.status,
    claimedBy: null,
    claimedAt: null,
  });
  if (input.status === "available") {
    const organizations = await OrganizationModel.find({ type: "charity", verified: true })
      .select("_id lat lng")
      .lean<Array<{ _id: Types.ObjectId; lat: number; lng: number }>>();
    const nearbyIds = organizations
      .filter((organization) =>
        calculateDistanceKm(input.lat, input.lng, organization.lat, organization.lng) <= 10,
      )
      .map((organization) => organization._id);
    const recipients = nearbyIds.length
      ? await UserModel.find({ role: "charity", organizationId: { $in: nearbyIds } })
          .select("_id")
          .lean<Array<{ _id: Types.ObjectId }>>()
      : [];
    await createUserNotifications(
      recipients.map((user) => user._id.toString()),
      {
        type: "listing_published",
        listingId: created._id.toString(),
        title: "New food nearby",
        message: `${created.title} is available near your organization.`,
      },
    );
  }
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

  if (input.status === "cancelled") {
    const cancelled = await ListingModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(listingId),
        donorId: new Types.ObjectId(donorId),
        status: { $in: ["draft", "available"] },
      },
      { $set: { status: "cancelled" } },
      { returnDocument: "after" },
    ).lean<LeanListing | null>();
    if (!cancelled) return { ok: false, reason: "not_editable" };

    await createUserNotifications(await getUserIdsByRole("admin"), {
      type: "listing_cancelled",
      listingId,
      title: "Food listing cancelled",
      message: `${cancelled.title ?? "A food listing"} was cancelled by its donor.`,
    });
    return { ok: true, listing: toDonorListingDto(cancelled, new Date()) };
  }

  const optionalFields = {
    title: input.title,
    category: input.category,
    servings: input.servings,
    expiresAt: input.expiresAt,
    pickupDeadline: input.pickupDeadline,
    lat: input.lat,
    lng: input.lng,
  };
  const unsetFields = Object.fromEntries(
    Object.entries(optionalFields)
      .filter(([, value]) => value === undefined)
      .map(([key]) => [key, 1]),
  );
  const updated = await ListingModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(listingId),
      donorId: new Types.ObjectId(donorId),
      status: { $in: ["draft", "available"] },
    },
    {
      $set: {
        description: input.description,
        area: input.area,
        address: input.address,
        status: input.status,
        ...Object.fromEntries(
          Object.entries(optionalFields).filter(([, value]) => value !== undefined),
        ),
      },
      ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
    },
    { returnDocument: "after", runValidators: true },
  ).lean<LeanListing | null>();

  if (!updated) return { ok: false, reason: "not_editable" };
  return { ok: true, listing: toDonorListingDto(updated, new Date()) };
}
