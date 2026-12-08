import type { EventItem } from "@/types/seatspot";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
  }
}

export class FirebaseConfigError extends AppError {
  constructor(
    message = "Cloud Firestore is not configured on this server. Set Firebase Admin credentials to load live inventory."
  ) {
    super(message, 503, "FIREBASE_NOT_CONFIGURED");
  }
}

export class AuthError extends AppError {
  constructor(message = "Authentication failed.", status = 401, code = "UNAUTHORIZED") {
    super(message, status, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found.") {
    super(message, 404, "NOT_FOUND");
  }
}

export class SoldOutError extends AppError {
  public readonly event: EventItem;

  constructor(message: string, event: EventItem) {
    super(message, 409, "SOLD_OUT");
    this.event = event;
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = "CONFLICT") {
    super(message, 409, code);
  }
}

export class RequestValidationError extends AppError {
  public readonly fieldErrors?: Record<string, string>;

  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message, 400, "VALIDATION_ERROR");
    this.fieldErrors = fieldErrors;
  }
}
