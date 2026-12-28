import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingForm } from "@/components/listings/listing-form";
import { requireRole } from "@/lib/require-user";
import { getDonorListingById } from "@/lib/services/listings";

export const instant = false;

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole(["donor"]);
  const { id } = await params;
  const listing = await getDonorListingById(user.id, id);

  if (!listing) {
    notFound();
  }

  return (
    <main className="page-container" style={{ paddingBlock: 56, maxWidth: 860 }}>
      <Link href="/dashboard/donor" style={{ color: "var(--green)", fontWeight: 600, fontSize: 14 }}>
        ← Back to donor dashboard
      </Link>
      <h1 style={{ fontSize: 38, margin: "12px 0 8px" }}>Edit listing</h1>
      <p style={{ color: "var(--muted)", margin: "0 0 28px" }}>
        Update details before a verified charity claims this food.
      </p>
      {listing.status !== "draft" && listing.status !== "available" ? (
        <div
          style={{
            background: "#fff",
            border: "1px solid var(--border)",
            borderRadius: 16,
            padding: 24,
          }}
        >
          <p style={{ margin: 0, color: "var(--muted)" }}>
            This listing is currently <strong>{listing.status}</strong> and can no longer be edited.
          </p>
        </div>
      ) : (
        <ListingForm mode="edit" initial={listing} />
      )}
    </main>
  );
}
