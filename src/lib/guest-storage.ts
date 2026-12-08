import type { GuestBookingCredential } from "@/types/seatspot";

const STORAGE_KEY = "seatspot_guest_bookings";

/**
 * Stores ONLY non-personal booking references and guest cancellation tokens
 * for the current browser. Never stores names, emails, or event inventory.
 */
export function readGuestBookingCredentials(): GuestBookingCredential[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is GuestBookingCredential =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as GuestBookingCredential).reference === "string" &&
        typeof (item as GuestBookingCredential).cancelToken === "string"
    );
  } catch {
    return [];
  }
}

export function saveGuestBookingCredential(credential: GuestBookingCredential): void {
  if (typeof window === "undefined") {
    return;
  }
  const existing = readGuestBookingCredentials();
  const deduped = existing.filter((item) => item.reference !== credential.reference);
  const next = [{ reference: credential.reference, cancelToken: credential.cancelToken }, ...deduped];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getGuestCancelToken(reference: string): string | null {
  const found = readGuestBookingCredentials().find((item) => item.reference === reference);
  return found ? found.cancelToken : null;
}
