import Link from "next/link";
import { ListingForm } from "@/components/listings/listing-form";
import { requireRole } from "@/lib/require-user";

export const instant = false;

export default async function NewListingPage() {
  await requireRole(["donor"]);

  return (
    <main className="page-container" style={{ paddingBlock: 56, maxWidth: 860 }}>
      <Link href="/dashboard/donor" style={{ color: "var(--green)", fontWeight: 600, fontSize: 14 }}>
        ← Back to donor dashboard
      </Link>
      <h1 style={{ fontSize: 38, margin: "12px 0 8px" }}>Post surplus food</h1>
      <p style={{ color: "var(--muted)", margin: "0 0 28px" }}>
        Expiry is required and is never guessed by AI.
      </p>
      <ListingForm mode="create" />
    </main>
  );
}
