import "server-only";

import { connectToDatabase } from "@/lib/db";
import { AiUsageModel } from "@/models/ai-usage";

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) return fallback;
  return num;
}

export function getAiQuotaLimits(env: Record<string, string | undefined> = process.env) {
  return {
    perUserDailyLimit: parsePositiveInt(env.AI_PER_USER_DAILY_LIMIT, 5),
    globalDailyLimit: parsePositiveInt(env.AI_GLOBAL_DAILY_LIMIT, 30),
  };
}

function getUtcDateKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function getExpiryDate(now: Date): Date {
  // Expire 48 hours after creation so TTL cleanup never races near UTC midnight.
  return new Date(now.getTime() + 48 * 60 * 60 * 1000);
}

async function consumeBucket(key: string, limit: number, expiresAt: Date): Promise<boolean> {
  await AiUsageModel.updateOne(
    { key },
    { $setOnInsert: { key, count: 0, expiresAt } },
    { upsert: true },
  );

  const updated = await AiUsageModel.findOneAndUpdate(
    { key, count: { $lt: limit } },
    { $inc: { count: 1 } },
    { returnDocument: "after" },
  ).lean();

  return Boolean(updated);
}

export type QuotaCheckResult =
  | { allowed: true }
  | { allowed: false; reason: "user_limit" | "global_limit"; message: string };

/**
 * Atomically checks and consumes both per-user and global daily AI quota buckets.
 */
export async function consumeAiQuota(
  userId: string,
  now: Date = new Date(),
  env: Record<string, string | undefined> = process.env,
): Promise<QuotaCheckResult> {
  const { perUserDailyLimit, globalDailyLimit } = getAiQuotaLimits(env);
  const dateKey = getUtcDateKey(now);
  const expiresAt = getExpiryDate(now);

  await connectToDatabase();

  const globalKey = `global:${dateKey}`;
  const userKey = `user:${userId}:${dateKey}`;

  const globalAllowed = await consumeBucket(globalKey, globalDailyLimit, expiresAt);
  if (!globalAllowed) {
    return {
      allowed: false,
      reason: "global_limit",
      message: "Daily AI limit reached across the platform. Showing verified records instead.",
    };
  }

  const userAllowed = await consumeBucket(userKey, perUserDailyLimit, expiresAt);
  if (!userAllowed) {
    // Refund the global slot so rejected user requests do not burn global quota.
    await AiUsageModel.updateOne(
      { key: globalKey, count: { $gt: 0 } },
      { $inc: { count: -1 } },
    );
    return {
      allowed: false,
      reason: "user_limit",
      message: "You have reached your daily AI assistant limit. Showing verified records instead.",
    };
  }

  return { allowed: true };
}
