export type WeeklyImpactMetrics = {
  listingsPosted: number;
  listingsClaimed: number;
  deliveriesCompleted: number;
  servingsDelivered: number;
};

export function formatImpactReport(metrics: WeeklyImpactMetrics): string {
  return `Over the past 7 days: ${metrics.listingsPosted} listings were posted, ${metrics.listingsClaimed} were claimed, and ${metrics.deliveriesCompleted} deliveries were completed, reaching ${metrics.servingsDelivered} servings.`;
}
