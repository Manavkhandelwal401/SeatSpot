import { NextRequest } from "next/server";
import {
  getAdminFirestore,
  requireBearerToken,
  verifyOptionalBearerToken,
} from "@/lib/firebase/admin";
import { RequestValidationError } from "@/lib/server/errors";
import {
  asFirestoreLike,
  createBooking,
  listUserBookings,
} from "@/lib/server/firestore-service";
import { handleApiError, jsonNoStore } from "@/lib/server/http";
import { validateBookingPayload } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireBearerToken(request.headers.get("authorization"));
    const db = asFirestoreLike(getAdminFirestore());
    const bookings = await listUserBookings(db, user.uid);
    return jsonNoStore({ bookings }, 200);
  } catch (err) {
    return handleApiError("GET /api/bookings", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await verifyOptionalBearerToken(request.headers.get("authorization"));

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new RequestValidationError("Request body must be valid JSON.");
    }

    if (!rawBody || typeof rawBody !== "object") {
      throw new RequestValidationError("Invalid booking payload.");
    }

    const body = rawBody as Record<string, unknown>;
    const validation = validateBookingPayload({
      eventId: body.eventId,
      fullName: body.fullName,
      email: body.email,
      idempotencyKey: body.idempotencyKey,
    });

    if (!validation.valid) {
      throw new RequestValidationError(
        "Please fix the highlighted fields.",
        validation.errors as Record<string, string>
      );
    }

    const db = asFirestoreLike(getAdminFirestore());
    const result = await createBooking(db, {
      ...validation.data,
      userId: user?.uid ?? null,
    });

    return jsonNoStore(result, result.idempotentReplay ? 200 : 201);
  } catch (err) {
    return handleApiError("POST /api/bookings", err);
  }
}
