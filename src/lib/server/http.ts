import { NextResponse } from "next/server";
import {
  AppError,
  RequestValidationError,
  SoldOutError,
} from "@/lib/server/errors";

export function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export function handleApiError(route: string, err: unknown): NextResponse {
  if (err instanceof SoldOutError) {
    return jsonNoStore(
      {
        error: err.message,
        code: err.code,
        event: err.event,
      },
      409
    );
  }

  if (err instanceof RequestValidationError) {
    return jsonNoStore(
      {
        error: err.message,
        code: err.code,
        fieldErrors: err.fieldErrors ?? {},
      },
      400
    );
  }

  if (err instanceof AppError) {
    return jsonNoStore(
      {
        error: err.message,
        code: err.code,
      },
      err.status
    );
  }

  // Never log request bodies, PII, emails, names, or tokens
  const errorName = err instanceof Error ? err.name : "UnknownError";
  console.error(`[SeatSpot API] Unexpected error in ${route}: ${errorName}`);

  return jsonNoStore(
    {
      error: "A temporary server error occurred. Please try again.",
      code: "INTERNAL_ERROR",
    },
    500
  );
}
