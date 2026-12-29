import { analyzeSurplusPattern } from "@/lib/surplus-patterns";
import type { DonorListingDto } from "@/lib/services/listings";

export function SurplusPatternCard({ listings }: { listings: DonorListingDto[] }) {
  const pattern = analyzeSurplusPattern(listings.map((item) => ({
    createdAt: item.createdAt,
    status: item.status,
  })));

  if (pattern.totalListings < 4 || !pattern.mostCommonDay) return null;

  return (
    <aside style={cardStyle}>
      <span style={{ color: "var(--green)", fontSize: 12, fontWeight: 700 }}>SURPLUS PATTERN</span>
      <p style={{ margin: 0 }}>
        You usually post surplus food on <strong>{pattern.mostCommonDay}</strong> ({pattern.count} times).
        Consider setting a reminder for that day.
      </p>
    </aside>
  );
}

const cardStyle = {
  display: "grid",
  gap: 6,
  padding: 18,
  border: "1px solid #b7d8bf",
  borderRadius: 14,
  background: "#f0f8f1",
} as const;
