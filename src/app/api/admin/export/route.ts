import { escapeCsvCell } from "@/lib/csv";
import { requireApiRole } from "@/lib/permissions";
import { connectToDatabase } from "@/lib/db";
import { ListingModel } from "@/models/listing";

export async function GET() {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  await connectToDatabase();
  const listings = await ListingModel.find({})
    .select("title category servings status expiresAt pickupDeadline area address createdAt")
    .sort({ createdAt: -1 })
    .lean();

  const rows = [
    ["Title", "Category", "Servings", "Status", "Expires at", "Pickup deadline", "Area", "Address", "Created at"],
    ...listings.map((listing) => [
      listing.title,
      listing.category,
      listing.servings,
      listing.status,
      listing.expiresAt,
      listing.pickupDeadline,
      listing.area,
      listing.address,
      listing.createdAt,
    ]),
  ];
  const csv = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="foodbridge-listings.csv"',
      "Cache-Control": "no-store",
    },
  });
}
