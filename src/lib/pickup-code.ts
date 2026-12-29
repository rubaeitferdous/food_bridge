import { randomInt, timingSafeEqual } from "node:crypto";

export function generatePickupCode(): string {
  return String(randomInt(100000, 1_000_000));
}

export function isPickupCodeValid(expected: string | undefined, provided: string): boolean {
  if (!expected || !/^\d{6}$/.test(provided) || !/^\d{6}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}
