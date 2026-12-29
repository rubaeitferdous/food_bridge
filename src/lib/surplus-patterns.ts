const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type SurplusPattern = {
  totalListings: number;
  mostCommonDay: (typeof WEEKDAYS)[number] | null;
  count: number;
};

export function analyzeSurplusPattern(
  listings: ReadonlyArray<{ createdAt: string; status: string }>,
): SurplusPattern {
  const counts = new Map<string, number>();
  const eligible = listings.filter((listing) => listing.status !== "draft");

  for (const listing of eligible) {
    const date = new Date(listing.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const weekday = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "Asia/Dhaka",
    }).format(date);
    counts.set(weekday, (counts.get(weekday) ?? 0) + 1);
  }

  const mostCommonDay = [...counts.entries()]
    .sort(([dayA, countA], [dayB, countB]) => {
      if (countA !== countB) return countB - countA;
      return WEEKDAYS.indexOf(dayA as (typeof WEEKDAYS)[number]) -
        WEEKDAYS.indexOf(dayB as (typeof WEEKDAYS)[number]);
    })[0];

  return {
    totalListings: [...counts.values()].reduce((total, count) => total + count, 0),
    mostCommonDay: mostCommonDay?.[0] as (typeof WEEKDAYS)[number] | undefined ?? null,
    count: mostCommonDay?.[1] ?? 0,
  };
}
