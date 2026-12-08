const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BOOKING_REF_REGEX = /^SS-[A-Z0-9]{6}$/;
const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export interface ValidationErrors {
  fullName?: string;
  email?: string;
  eventId?: string;
  idempotencyKey?: string;
}

export function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function validateFullName(value: unknown): string | null {
  const trimmed = normalizeText(value);
  if (!trimmed) {
    return "Full name is required.";
  }
  if (trimmed.length < 2) {
    return "Full name must be at least 2 characters.";
  }
  if (trimmed.length > 100) {
    return "Full name must be 100 characters or fewer.";
  }
  return null;
}

export function validateEmail(value: unknown): string | null {
  const trimmed = normalizeText(value).toLowerCase();
  if (!trimmed) {
    return "Email address is required.";
  }
  if (trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return null;
}

export function isValidBookingReference(value: unknown): value is string {
  return typeof value === "string" && BOOKING_REF_REGEX.test(value.trim());
}

export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && IDEMPOTENCY_KEY_REGEX.test(value.trim());
}

export function validateBookingPayload(payload: {
  eventId?: unknown;
  fullName?: unknown;
  email?: unknown;
  idempotencyKey?: unknown;
}): { valid: true; data: { eventId: string; fullName: string; email: string; idempotencyKey: string } } | { valid: false; errors: ValidationErrors } {
  const errors: ValidationErrors = {};

  const eventId = normalizeText(payload.eventId);
  if (!eventId || !/^[a-zA-Z0-9_-]{2,80}$/.test(eventId)) {
    errors.eventId = "Valid event ID is required.";
  }

  const fullNameError = validateFullName(payload.fullName);
  if (fullNameError) {
    errors.fullName = fullNameError;
  }

  const emailError = validateEmail(payload.email);
  if (emailError) {
    errors.email = emailError;
  }

  const idempotencyKey = normalizeText(payload.idempotencyKey);
  if (!isValidIdempotencyKey(idempotencyKey)) {
    errors.idempotencyKey = "Valid idempotency key is required.";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      eventId,
      fullName: normalizeText(payload.fullName),
      email: normalizeText(payload.email).toLowerCase(),
      idempotencyKey,
    },
  };
}
