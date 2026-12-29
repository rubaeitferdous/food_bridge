import "dotenv/config";

import mongoose, { type HydratedDocument } from "mongoose";
import { connectToDatabase } from "../src/lib/db";
import { AiUsageModel } from "../src/models/ai-usage";
import { DeliveryModel } from "../src/models/delivery";
import { ListingModel } from "../src/models/listing";
import { OrganizationModel, type OrganizationRecord } from "../src/models/organization";
import { UserModel, type UserRecord } from "../src/models/user";

function requireRecord<T>(record: unknown, description: string): T {
  if (!record) throw new Error(`Could not seed ${description}.`);
  return record as T;
}

async function seed() {
  console.info("Connecting to MongoDB Atlas...");
  await connectToDatabase();
  console.info("MongoDB connection established.");
  await Promise.all([
    UserModel.init(),
    OrganizationModel.init(),
    ListingModel.init(),
    DeliveryModel.init(),
    AiUsageModel.init(),
  ]);

  const donorOrganization = requireRecord<HydratedDocument<OrganizationRecord>>(
    await OrganizationModel.findOneAndUpdate(
      { slug: "sample-community-food-hub" },
      {
        $set: {
          name: "Sample Community Food Hub",
          type: "donor",
          verified: true,
          capacity: 0,
          lat: 23.78,
          lng: 90.41,
          pickupLeadMinutes: 0,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ),
    "sample donor organization",
  );

  const verifiedCharity = requireRecord<HydratedDocument<OrganizationRecord>>(
    await OrganizationModel.findOneAndUpdate(
      { slug: "sample-green-table" },
      {
        $set: {
          name: "Sample Green Table",
          type: "charity",
          verified: true,
          capacity: 30,
          lat: 23.76,
          lng: 90.39,
          pickupLeadMinutes: 30,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ),
    "verified sample charity",
  );

  const pendingCharity = requireRecord<HydratedDocument<OrganizationRecord>>(
    await OrganizationModel.findOneAndUpdate(
      { slug: "sample-riverbank-kitchen" },
      {
        $set: {
          name: "Sample Riverbank Kitchen",
          type: "charity",
          verified: false,
          capacity: 50,
          lat: 23.77,
          lng: 90.42,
          pickupLeadMinutes: 45,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ),
    "unverified sample charity",
  );

  const userSeeds = [
    { email: "admin@foodbridge.test", name: "Sample Admin", role: "admin" as const, organizationId: null },
    {
      email: "donor@foodbridge.test",
      name: "Sample Donor",
      role: "donor" as const,
      organizationId: donorOrganization._id,
    },
    {
      email: "verified-charity@foodbridge.test",
      name: "Sample Verified Charity User",
      role: "charity" as const,
      organizationId: verifiedCharity._id,
    },
    {
      email: "pending-charity@foodbridge.test",
      name: "Sample Pending Charity User",
      role: "charity" as const,
      organizationId: pendingCharity._id,
    },
    {
      email: "volunteer@foodbridge.test",
      name: "Sample Volunteer",
      role: "volunteer" as const,
      organizationId: null,
    },
  ];

  const donor = requireRecord<HydratedDocument<UserRecord>>(
    await UserModel.findOneAndUpdate(
      { email: "donor@foodbridge.test" },
      {
        $set: {
          name: "Sample Donor",
          emailVerified: false,
          role: "donor",
          organizationId: donorOrganization._id,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ),
    "sample donor user",
  );

  await Promise.all(
    userSeeds
      .filter((user) => user.email !== "donor@foodbridge.test")
      .map(async (user) => {
        await UserModel.findOneAndUpdate(
          { email: user.email },
          { $set: { ...user, emailVerified: false } },
          { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
        );
      }),
  );

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const listingSeeds = [
    {
      seedKey: "sample-rice-fresh",
      donorId: donor._id,
      title: "Cooked rice and lentils",
      description: "A sample listing of freshly prepared rice and lentils.",
      category: "Prepared meal",
      servings: 20,
      expiresAt: new Date(now + 5 * hour),
      pickupDeadline: new Date(now + 4 * hour),
      lat: 23.78,
      lng: 90.41,
      status: "available" as const,
      claimedBy: null,
      claimedAt: null,
    },
    {
      seedKey: "sample-vegetable-curry-fresh",
      donorId: donor._id,
      title: "Vegetable curry",
      description: "A sample listing of vegetable curry for local pickup.",
      category: "Prepared meal",
      servings: 30,
      expiresAt: new Date(now + 10 * hour),
      pickupDeadline: new Date(now + 8 * hour),
      lat: 23.78,
      lng: 90.41,
      status: "available" as const,
      claimedBy: null,
      claimedAt: null,
    },
    {
      seedKey: "sample-bread-expired",
      donorId: donor._id,
      title: "Bread and buns",
      description: "An expired sample listing for negative-case checks.",
      category: "Bakery",
      servings: 35,
      expiresAt: new Date(now - 2 * hour),
      pickupDeadline: new Date(now - 3 * hour),
      lat: 23.78,
      lng: 90.41,
      status: "available" as const,
      claimedBy: null,
      claimedAt: null,
    },
  ];

  await Promise.all(
    listingSeeds.map((listing) =>
      ListingModel.findOneAndUpdate(
        { seedKey: listing.seedKey },
        { $set: listing },
        { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
      ),
    ),
  );

  const [storedUsers, storedCharities, storedListings] = await Promise.all([
    UserModel.find({ email: { $in: userSeeds.map((user) => user.email) } }).select("role").lean(),
    OrganizationModel.find({ slug: { $in: ["sample-green-table", "sample-riverbank-kitchen"] } })
      .select("verified")
      .lean(),
    ListingModel.find({ seedKey: { $in: listingSeeds.map((listing) => listing.seedKey) } })
      .select("expiresAt")
      .lean(),
  ]);

  const roles = new Set(storedUsers.map((user) => user.role));
  const hasVerifiedAndUnverifiedCharity =
    storedCharities.some((organization) => organization.verified) &&
    storedCharities.some((organization) => !organization.verified);
  const verificationNow = new Date();
  const hasFreshAndExpiredListing =
    storedListings.some((listing) => listing.expiresAt && listing.expiresAt > verificationNow) &&
    storedListings.some((listing) => listing.expiresAt && listing.expiresAt <= verificationNow);

  if (
    storedUsers.length !== userSeeds.length ||
    roles.size !== 4 ||
    storedCharities.length !== 2 ||
    !hasVerifiedAndUnverifiedCharity ||
    storedListings.length !== listingSeeds.length ||
    !hasFreshAndExpiredListing
  ) {
    throw new Error("Seed verification failed for the expected synthetic records.");
  }

  console.info(
    `Seed complete and verified: ${userSeeds.length} users across ${roles.size} roles, 3 organizations, and ${listingSeeds.length} listings with fresh and expired examples (synthetic, upserted by stable keys).`,
  );
}

seed()
  .catch((error: unknown) => {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const mongoError = error as { code?: unknown; codeName?: unknown };
    console.error(
      `Seed failed (${errorName}, code ${String(mongoError.code ?? "n/a")}, ${String(mongoError.codeName ?? "no code name")}). Check MongoDB permissions and Atlas configuration.`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
