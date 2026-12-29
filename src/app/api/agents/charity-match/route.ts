import { Types } from "mongoose";
import { z } from "zod";
import { runAgent } from "@/lib/ai/agent";
import { complete } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import { anonymizeTopMatches, restoreCharityNames } from "@/lib/ai/tools/charity-match";
import { connectToDatabase } from "@/lib/db";
import { matchCharitiesForListing } from "@/lib/matching";
import { requireApiRole } from "@/lib/permissions";
import { getUserOrganization } from "@/lib/services/claims";
import { ListingModel, type ListingStatus } from "@/models/listing";
import { OrganizationModel } from "@/models/organization";

const requestSchema = z.object({
  listingId: z.string().trim().min(1),
});

export async function POST(request: Request) {
  const access = await requireApiRole(["admin", "donor", "charity"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success || !Types.ObjectId.isValid(parsed.data.listingId)) {
    return Response.json({ error: "A valid listingId is required." }, { status: 400 });
  }

  await connectToDatabase();
  const listing = await ListingModel.findById(parsed.data.listingId)
    .select("donorId status servings expiresAt pickupDeadline lat lng")
    .lean<{
      _id: Types.ObjectId;
      donorId: Types.ObjectId;
      status: ListingStatus;
      servings: number;
      expiresAt: Date;
      pickupDeadline: Date;
      lat: number;
      lng: number;
    } | null>();

  if (!listing) {
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  // Donors can only request matches for their own listings.
  if (access.user.role === "donor" && listing.donorId.toString() !== access.user.id) {
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  const now = new Date();
  const generatedAt = now.toISOString();

  if (listing.status !== "available" || listing.expiresAt.getTime() <= now.getTime()) {
    return Response.json({
      mode: "fallback",
      generatedAt,
      summary: "This listing is expired or no longer available for matching.",
      explanations: [],
      matches: [],
      evidence: [],
      notice: "Expired or unavailable listings cannot be matched or claimed.",
    });
  }

  const charityOrganization =
    access.user.role === "charity" ? await getUserOrganization(access.user.id) : null;
  if (access.user.role === "charity" && !charityOrganization) {
    return Response.json({ error: "Link a charity organization to view your match details." }, { status: 403 });
  }

  const charityFilter = charityOrganization
    ? { _id: new Types.ObjectId(charityOrganization.id) }
    : {};
  const charityDocs = await OrganizationModel.find({
    type: "charity",
    verified: true,
    ...charityFilter,
  })
    .select("name type verified capacity reservedServings lat lng pickupLeadMinutes")
    .lean<
      Array<{
        _id: Types.ObjectId;
        name: string;
        type: "charity";
        verified: boolean;
        capacity: number;
        reservedServings?: number;
        lat: number;
        lng: number;
        pickupLeadMinutes: number;
      }>
    >();

  // Reuse Stage 6 deterministic matcher — unverified, too-small, or too-late charities are dropped.
  const eligible = matchCharitiesForListing(
    {
      id: listing._id.toString(),
      status: listing.status,
      servings: listing.servings,
      expiresAt: listing.expiresAt,
      pickupDeadline: listing.pickupDeadline,
      lat: listing.lat,
      lng: listing.lng,
    },
    charityDocs.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      type: c.type,
      verified: c.verified,
      capacity: c.capacity,
      reservedServings: c.reservedServings,
      lat: c.lat,
      lng: c.lng,
      pickupLeadMinutes: c.pickupLeadMinutes,
    })),
    now,
  );

  const bundle = anonymizeTopMatches(eligible, access.user.role === "charity" ? 1 : 3);
  const publicMatches = bundle.topMatches.map(({ evidenceId, match }) => ({
    evidenceId,
    charityId: match.charityId,
    name: match.name,
    distanceKm: match.distanceKm,
    capacity: match.capacity,
    pickupLeadMinutes: match.pickupLeadMinutes,
  }));

  const fallbackResponse = (notice: string) => ({
    mode: "fallback" as const,
    generatedAt,
    summary: bundle.topMatches.length
      ? `Top ${bundle.topMatches.length} verified ${bundle.topMatches.length === 1 ? "charity" : "charities"} ranked by distance.`
      : "No verified charities currently meet the capacity and pickup deadline.",
    explanations: bundle.topMatches.map(({ evidenceId, match }) => ({
      text: `${match.name}: capacity ${match.capacity}, ${match.distanceKm} km away, ${match.pickupLeadMinutes} min pickup lead.`,
      evidenceIds: [evidenceId],
    })),
    matches: publicMatches,
    evidence: bundle.evidence.map((e) => ({
      id: e.id,
      text: restoreCharityNames(e.text, bundle.labelMap),
    })),
    notice,
  });

  if (bundle.topMatches.length === 0) {
    return Response.json(fallbackResponse("No eligible verified charities found."));
  }

  if (process.env.AI_AGENTS_ENABLED !== "true") {
    return Response.json(
      fallbackResponse("AI is turned off — showing deterministic matches from verified data."),
    );
  }

  const quota = await consumeAiQuota(access.user.id);
  if (!quota.allowed) {
    return Response.json(fallbackResponse(quota.message));
  }

  const run = await runAgent({
    task: "Explain concisely why the supplied top verified charity matches fit the listing. Refer to charities only by their supplied labels (Charity A, Charity B, Charity C). Never invent charities, distances, capacities, or safety judgments. Never recommend claiming expired food.",
    read: async () => bundle.evidence,
    complete: (system, data) => complete(system, data),
  });

  if (run.mode === "fallback") {
    return Response.json(
      fallbackResponse("AI unavailable — showing deterministic matches from verified data."),
    );
  }

  return Response.json({
    mode: "live",
    provider: run.provider,
    model: run.model,
    generatedAt: run.generatedAt,
    summary: restoreCharityNames(run.output.summary, bundle.labelMap),
    explanations: run.output.suggestions.map((s) => ({
      text: restoreCharityNames(s.text, bundle.labelMap),
      evidenceIds: s.evidenceIds,
    })),
    matches: publicMatches,
    evidence: run.evidence.map((e) => ({
      id: e.id,
      text: restoreCharityNames(e.text, bundle.labelMap),
    })),
  });
}
