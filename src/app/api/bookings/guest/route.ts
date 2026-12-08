import { NextRequest } from "next/server";
import { getAdminFirestore } from "@/lib/firebase/admin";
import { RequestValidationError } from "@/lib/server/errors";
import {
  asFirestoreLike,
  lookupGuestBookings,
} from "@/lib/server/firestore-service";
import { handleApiError, jsonNoStore } from "@/lib/server/http";
import { isValidBookingReference } from "@/lib/validation";
import type { GuestBookingCredential } from "@/types/seatspot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new RequestValidationError("Request body must be valid JSON.");
    }

    const body = rawBody as { credentials?: unknown };
    if (!body || !Array.isArray(body.credentials)) {
      throw new RequestValidationError("Credentials array is required.");
    }

    const validCredentials: GuestBookingCredential[] = [];
    for (const item of body.credentials) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const record = item as { reference?: unknown; cancelToken?: unknown };
      if (
        isValidBookingReference(record.reference) &&
        typeof record.cancelToken === "string" &&
        record.cancelToken.length >= 16 &&
        record.cancelToken.length <= 128
      ) {
        validCredentials.push({
          reference: record.reference.trim(),
          cancelToken: record.cancelToken,
        });
      }
    }

    if (validCredentials.length === 0) {
      return jsonNoStore({ bookings: [] }, 200);
    }

    const db = asFirestoreLike(getAdminFirestore());
    const bookings = await lookupGuestBookings(db, validCredentials);
    return jsonNoStore({ bookings }, 200);
  } catch (err) {
    return handleApiError("POST /api/bookings/guest", err);
  }
}
