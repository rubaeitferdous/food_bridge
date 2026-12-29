import { z } from "zod";
import { requireApiRole } from "@/lib/permissions";
import { getUserNotifications, markUserNotificationsRead } from "@/lib/services/notifications";

const updateSchema = z.object({ markAllRead: z.literal(true) }).strict();

export async function GET() {
  const access = await requireApiRole(["admin", "donor", "charity", "volunteer"]);
  if ("response" in access) return access.response;

  return Response.json(await getUserNotifications(access.user.id));
}

export async function PATCH(request: Request) {
  const access = await requireApiRole(["admin", "donor", "charity", "volunteer"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }
  if (!updateSchema.safeParse(body).success) {
    return Response.json({ error: "Provide markAllRead: true." }, { status: 400 });
  }

  await markUserNotificationsRead(access.user.id);
  return Response.json({ success: true });
}
