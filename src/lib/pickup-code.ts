import { randomInt, timingSafeEqual } from "node:crypto";

export function generatePickupCode(): string {
  return String(randomInt(1000, 10_000));
}

export function isPickupCodeValid(expected: string | undefined, provided: string): boolean {
  if (!expected || !/^\d{4}$/.test(provided) || !/^\d{4}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}
