export type ClaimOrgSnapshot = {
  type: "donor" | "charity";
  verified: boolean;
  capacity: number;
};

export type ClaimListingSnapshot = {
  status: string;
  servings: number;
  expiresAt: Date;
};

export type ClaimEligibilityResult =
  | { eligible: true }
  | { eligible: false; status: 403 | 409; error: string };

/**
 * Server-side business rules guarding every claim attempt.
 * Atomicity is enforced separately via MongoDB `findOneAndUpdate`.
 */
export function evaluateClaimEligibility(
  org: ClaimOrgSnapshot | null,
  listing: ClaimListingSnapshot,
  now: Date = new Date(),
): ClaimEligibilityResult {
  if (!org) {
    return {
      eligible: false,
      status: 403,
      error: "Link a charity organization before claiming food.",
    };
  }

  if (org.type !== "charity") {
    return {
      eligible: false,
      status: 403,
      error: "Only charity organizations can claim food listings.",
    };
  }

  if (!org.verified) {
    return {
      eligible: false,
      status: 403,
      error: "Only verified charities can claim food listings.",
    };
  }

  if (listing.status !== "available") {
    return {
      eligible: false,
      status: 409,
      error: "This listing is no longer available.",
    };
  }

  if (listing.expiresAt.getTime() <= now.getTime()) {
    return {
      eligible: false,
      status: 409,
      error: "Expired food cannot be claimed.",
    };
  }

  if (org.capacity < listing.servings) {
    return {
      eligible: false,
      status: 409,
      error: `This listing requires ${listing.servings} servings, which exceeds your organization capacity of ${org.capacity}.`,
    };
  }

  return { eligible: true };
}
