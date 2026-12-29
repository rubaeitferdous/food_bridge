export type BriefPickup = {
  id: string;
  title: string;
  pickupDeadline: string | null;
  listingServings: number;
  status: string;
};

export function getDhakaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

export function selectTodaysPickups<T extends BriefPickup>(deliveries: readonly T[], now: Date): T[] {
  const today = getDhakaDateKey(now);
  return deliveries
    .filter(
      (delivery) =>
        delivery.status !== "delivered" &&
        delivery.pickupDeadline !== null &&
        getDhakaDateKey(new Date(delivery.pickupDeadline)) === today,
    )
    .sort((a, b) => {
      if (!a.pickupDeadline) return 1;
      if (!b.pickupDeadline) return -1;
      return Date.parse(a.pickupDeadline) - Date.parse(b.pickupDeadline);
    });
}

export function formatDeliveryBrief(pickups: readonly BriefPickup[]): string {
  if (pickups.length === 0) return "You have no assigned pickups scheduled for today.";
  const firstDeadline = pickups[0].pickupDeadline;
  const firstTime = firstDeadline
    ? new Intl.DateTimeFormat("en-BD", {
        timeZone: "Asia/Dhaka",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(firstDeadline))
    : "the scheduled time";
  return `You have ${pickups.length} pickup${pickups.length === 1 ? "" : "s"} today. Start with "${pickups[0].title}" at ${firstTime}, then follow the listed deadline order.`;
}
