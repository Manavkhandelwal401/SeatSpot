import { NextRequest } from "next/server";
import {
  getAdminFirestore,
  verifyOptionalBearerToken,
} from "@/lib/firebase/admin";
import { RequestValidationError } from "@/lib/server/errors";
import {
  asFirestoreLike,
  cancelBooking,
} from "@/lib/server/firestore-service";
import { handleApiError, jsonNoStore } from "@/lib/server/http";
import { isValidBookingReference } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    const normalizedRef = reference?.trim().toUpperCase();
    if (!isValidBookingReference(normalizedRef)) {
      throw new RequestValidationError("Invalid booking reference format.");
    }

    const user = await verifyOptionalBearerToken(request.headers.get("authorization"));

    let cancelToken: string | null = null;
    try {
      const body = (await request.json()) as { cancelToken?: unknown } | null;
      if (body && typeof body.cancelToken === "string") {
        cancelToken = body.cancelToken;
      }
    } catch {
      // Body is optional when authenticated with a Bearer token
    }

    const db = asFirestoreLike(getAdminFirestore());
    const result = await cancelBooking(db, {
      reference: normalizedRef,
      userId: user?.uid ?? null,
      cancelToken,
    });

    return jsonNoStore(result, 200);
  } catch (err) {
    return handleApiError("POST /api/bookings/[reference]/cancel", err);
  }
}
