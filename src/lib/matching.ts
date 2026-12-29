import { calculateDistanceKm } from "./geo";

export type MatchableListing = {
  id: string;
  status: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
};

export type MatchableCharity = {
  id: string;
  name: string;
  type: "donor" | "charity";
  verified: boolean;
  capacity: number;
  reservedServings?: number;
  lat: number;
  lng: number;
  pickupLeadMinutes: number;
};

export type CharityMatch = {
  charityId: string;
  name: string;
  distanceKm: number;
  capacity: number;
  pickupLeadMinutes: number;
  evidence: string[];
};

/**
 * Deterministic matching used by both Stage 6 and Stage 9 (Charity Match Agent).
 * Removes expired/unavailable listings and unverified, too-small, or too-late charities,
 * then ranks eligible charities by shortest distance.
 */
export function matchCharitiesForListing(
  listing: MatchableListing,
  charities: readonly MatchableCharity[],
  now: Date = new Date(),
): CharityMatch[] {
  if (listing.status !== "available" || listing.expiresAt.getTime() <= now.getTime()) {
    return [];
  }

  const eligible: CharityMatch[] = [];

  for (const charity of charities) {
    if (charity.type !== "charity") continue;
    if (!charity.verified) continue;
    const remainingCapacity = Math.max(0, charity.capacity - (charity.reservedServings ?? 0));
    if (remainingCapacity < listing.servings) continue;

    const earliestArrivalMs = now.getTime() + charity.pickupLeadMinutes * 60_000;
    if (earliestArrivalMs > listing.pickupDeadline.getTime()) continue;

    const distanceKm = calculateDistanceKm(
      listing.lat,
      listing.lng,
      charity.lat,
      charity.lng,
    );

    eligible.push({
      charityId: charity.id,
      name: charity.name,
      distanceKm,
      capacity: remainingCapacity,
      pickupLeadMinutes: charity.pickupLeadMinutes,
      evidence: [
        "E1: Verified charity organization",
        `E2: Remaining capacity ${remainingCapacity} covers ${listing.servings} servings`,
        `E3: ${distanceKm} km away; ${charity.pickupLeadMinutes} min pickup lead meets deadline`,
      ],
    });
  }

  eligible.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    if (a.pickupLeadMinutes !== b.pickupLeadMinutes) {
      return a.pickupLeadMinutes - b.pickupLeadMinutes;
    }
    return b.capacity - a.capacity;
  });

  return eligible;
}

export function canTransitionDeliveryStatus(
  current: "assigned" | "picked_up" | "delivered" | "failed",
  next: "picked_up" | "delivered" | "failed",
): boolean {
  if (current === "assigned" && next === "picked_up") return true;
  if (current === "picked_up" && next === "delivered") return true;
  if ((current === "assigned" || current === "picked_up") && next === "failed") return true;
  return false;
}
