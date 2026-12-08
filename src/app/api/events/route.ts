import { getAdminFirestore } from "@/lib/firebase/admin";
import { asFirestoreLike, listEvents } from "@/lib/server/firestore-service";
import { handleApiError, jsonNoStore } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = asFirestoreLike(getAdminFirestore());
    const events = await listEvents(db);
    return jsonNoStore({ events }, 200);
  } catch (err) {
    return handleApiError("GET /api/events", err);
  }
}
