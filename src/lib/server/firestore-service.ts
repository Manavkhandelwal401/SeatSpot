import crypto from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { SEEDED_EVENTS } from "@/lib/seed-data";
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  SoldOutError,
} from "@/lib/server/errors";
import type {
  BookingStatus,
  CancelBookingResponse,
  CreateBookingResponse,
  EventItem,
  GuestBookingCredential,
  PublicBooking,
} from "@/types/seatspot";

const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const SEED_MAP = new Map(SEEDED_EVENTS.map((ev) => [ev.id, ev]));

export interface DocSnapshotLike {
  readonly exists: boolean;
  readonly id: string;
  data(): Record<string, unknown> | undefined;
}

export interface QuerySnapshotLike {
  readonly docs: DocSnapshotLike[];
}

export interface DocRefLike {
  readonly id: string;
  get(): Promise<DocSnapshotLike>;
  collection(path: string): CollectionRefLike;
}

export interface QueryLike {
  where(fieldPath: string, opStr: "==", value: unknown): QueryLike;
  orderBy(fieldPath: string, directionStr?: "asc" | "desc"): QueryLike;
  get(): Promise<QuerySnapshotLike>;
}

export interface CollectionRefLike extends QueryLike {
  doc(documentPath?: string): DocRefLike;
}

export interface TransactionLike {
  get(documentRef: DocRefLike): Promise<DocSnapshotLike>;
  set(documentRef: DocRefLike, data: Record<string, unknown>): unknown;
  update(documentRef: DocRefLike, data: Record<string, unknown>): unknown;
}

export interface FirestoreLike {
  collection(collectionPath: string): CollectionRefLike;
  runTransaction<T>(updateFunction: (transaction: TransactionLike) => Promise<T>): Promise<T>;
}

export function asFirestoreLike(db: Firestore): FirestoreLike {
  return db as unknown as FirestoreLike;
}

function generateBookingReference(): string {
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += REF_ALPHABET[bytes[i]! % REF_ALPHABET.length];
  }
  return `SS-${suffix}`;
}

function generateCancelToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function timestampToIso(value: unknown): string {
  if (!value) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return String(value);
}

function toEventItem(id: string, data: Record<string, unknown>): EventItem {
  const seeded = SEED_MAP.get(id);
  return {
    id,
    title: String(data.title ?? seeded?.title ?? ""),
    description: String(data.description ?? seeded?.description ?? ""),
    dateTime: String(data.dateTime ?? seeded?.dateTime ?? ""),
    venue: String(data.venue ?? seeded?.venue ?? ""),
    category: String(data.category ?? seeded?.category ?? "Workshop"),
    totalSeats: Number(data.totalSeats ?? seeded?.totalSeats ?? 0),
    availableSeats: Number(data.availableSeats ?? 0),
    sortOrder: Number(data.sortOrder ?? seeded?.sortOrder ?? 999),
  };
}

function getBookingOwnerUid(data: Record<string, unknown>): string | null {
  const raw =
    typeof data.ownerUid === "string"
      ? data.ownerUid
      : typeof data.userId === "string"
        ? data.userId
        : "";
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

function toPublicBooking(data: Record<string, unknown>): PublicBooking {
  const rawStatus = String(data.status ?? "confirmed").toLowerCase();
  const status: BookingStatus = rawStatus === "cancelled" ? "Cancelled" : "Confirmed";
  const ownerUid = getBookingOwnerUid(data);

  return {
    reference: String(data.reference ?? ""),
    eventId: String(data.eventId ?? ""),
    eventTitle: String(data.eventTitle ?? ""),
    eventDateTime: String(data.eventDateTime ?? data.dateTime ?? ""),
    eventVenue: String(data.eventVenue ?? data.venue ?? ""),
    seatCount: 1,
    status,
    createdAt: timestampToIso(data.createdAt),
    cancelledAt: data.cancelledAt ? timestampToIso(data.cancelledAt) : null,
    ownershipType: ownerUid ? "account" : "guest",
  };
}

/**
 * Idempotently seeds the 4 initial events inside a Firestore transaction.
 * Never resets existing seat counts on restart or across concurrent cold starts.
 */
export async function ensureSeededEvents(db: FirestoreLike): Promise<void> {
  const existingSnapshot = await db.collection("events").get();
  const existingIds = new Set(existingSnapshot.docs.map((d) => d.id));
  const missingEvents = SEEDED_EVENTS.filter((ev) => !existingIds.has(ev.id));

  if (missingEvents.length === 0) {
    return;
  }

  await db.runTransaction(async (tx) => {
    const eventRefs = missingEvents.map((ev) => db.collection("events").doc(ev.id));
    const eventSnaps = await Promise.all(eventRefs.map((ref) => tx.get(ref)));

    for (let i = 0; i < missingEvents.length; i += 1) {
      const snap = eventSnaps[i]!;
      const ev = missingEvents[i]!;
      if (!snap.exists) {
        tx.set(eventRefs[i]!, {
          id: ev.id,
          title: ev.title,
          description: ev.description,
          dateTime: ev.dateTime,
          venue: ev.venue,
          category: ev.category,
          totalSeats: ev.totalSeats,
          availableSeats: ev.availableSeats,
          lastBookingRef: "",
          sortOrder: ev.sortOrder,
        });
      }
    }
  });
}

export async function listEvents(db: FirestoreLike): Promise<EventItem[]> {
  await ensureSeededEvents(db);
  const snapshot = await db.collection("events").get();
  const items = snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return data ? toEventItem(doc.id, data) : null;
    })
    .filter((item): item is EventItem => item !== null);

  return items.sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
}

export interface CreateBookingParams {
  eventId: string;
  fullName: string;
  email: string;
  idempotencyKey: string;
  userId: string | null;
}

export async function createBooking(
  db: FirestoreLike,
  params: CreateBookingParams
): Promise<CreateBookingResponse> {
  await ensureSeededEvents(db);

  const ownerUidValue = params.userId ?? "";
  const idemDocId = hashToken(`${ownerUidValue}:${params.idempotencyKey}`);
  const idemRef = db.collection("idempotencyKeys").doc(idemDocId);
  const eventRef = db.collection("events").doc(params.eventId);

  return db.runTransaction(async (tx) => {
    const [idemSnap, eventSnap] = await Promise.all([tx.get(idemRef), tx.get(eventRef)]);

    if (idemSnap.exists) {
      const idemData = idemSnap.data() ?? {};
      const idemOwner = typeof idemData.ownerUid === "string" ? idemData.ownerUid : "";
      if (idemData.eventId !== params.eventId || idemOwner !== ownerUidValue) {
        throw new ConflictError(
          "This submission key was already used for a different booking request.",
          "IDEMPOTENCY_CONFLICT"
        );
      }
      const existingRef = String(idemData.bookingRef ?? "");
      const existingBookingSnap = await tx.get(db.collection("bookings").doc(existingRef));
      if (!existingBookingSnap.exists || !existingBookingSnap.data()) {
        throw new NotFoundError("Existing booking record could not be found.");
      }
      const currentSeats = eventSnap.exists
        ? Number(eventSnap.data()?.availableSeats ?? 0)
        : 0;
      return {
        booking: toPublicBooking(existingBookingSnap.data()!),
        cancelToken: null,
        updatedAvailableSeats: currentSeats,
        idempotentReplay: true,
      };
    }

    if (!eventSnap.exists || !eventSnap.data()) {
      throw new NotFoundError("Selected event was not found.");
    }

    const eventData = eventSnap.data()!;
    const currentEvent = toEventItem(eventSnap.id, eventData);

    if (currentEvent.availableSeats <= 0) {
      throw new SoldOutError(
        `"${currentEvent.title}" is now sold out. Another attendee reserved the last available seat.`,
        currentEvent
      );
    }

    // Reserve a unique SS-XXXXXX booking reference before any writes
    let reference = generateBookingReference();
    let bookingRefDoc = db.collection("bookings").doc(reference);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await tx.get(bookingRefDoc);
      if (!existing.exists) {
        break;
      }
      reference = generateBookingReference();
      bookingRefDoc = db.collection("bookings").doc(reference);
      if (attempt === 4) {
        throw new ConflictError("Could not allocate a unique booking reference. Please try again.");
      }
    }

    const nowIso = new Date().toISOString();
    const updatedSeats = currentEvent.availableSeats - 1;
    const isGuest = !params.userId;
    const cancelToken = isGuest ? generateCancelToken() : null;
    const cancelTokenHash = cancelToken ? hashToken(cancelToken) : "";

    tx.update(eventRef, {
      availableSeats: updatedSeats,
      lastBookingRef: reference,
    });

    // Non-PII public/owner booking record
    tx.set(bookingRefDoc, {
      reference,
      eventId: currentEvent.id,
      eventTitle: currentEvent.title,
      dateTime: currentEvent.dateTime,
      venue: currentEvent.venue,
      seats: 1,
      status: "confirmed",
      ownerUid: ownerUidValue,
      cancelTokenHash,
      confirmedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      cancelledAt: null,
    });

    // Attendee PII isolated exclusively in private subcollection
    const attendeePrivateRef = bookingRefDoc.collection("attendee").doc("details");
    tx.set(attendeePrivateRef, {
      attendeeName: params.fullName,
      attendeeEmail: params.email,
      createdAt: nowIso,
    });

    tx.set(idemRef, {
      bookingRef: reference,
      eventId: currentEvent.id,
      ownerUid: ownerUidValue,
      createdAt: nowIso,
    });

    const booking: PublicBooking = {
      reference,
      eventId: currentEvent.id,
      eventTitle: currentEvent.title,
      eventDateTime: currentEvent.dateTime,
      eventVenue: currentEvent.venue,
      seatCount: 1,
      status: "Confirmed",
      createdAt: nowIso,
      cancelledAt: null,
      ownershipType: isGuest ? "guest" : "account",
    };

    return {
      booking,
      cancelToken,
      updatedAvailableSeats: updatedSeats,
      idempotentReplay: false,
    };
  });
}

export async function listUserBookings(
  db: FirestoreLike,
  userId: string
): Promise<PublicBooking[]> {
  const snapshot = await db
    .collection("bookings")
    .where("ownerUid", "==", userId)
    .get();

  const items = snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return data ? toPublicBooking(data) : null;
    })
    .filter((item): item is PublicBooking => item !== null);

  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function lookupGuestBookings(
  db: FirestoreLike,
  credentials: GuestBookingCredential[]
): Promise<PublicBooking[]> {
  const uniqueMap = new Map<string, string>();
  for (const cred of credentials.slice(0, 25)) {
    if (cred.reference && cred.cancelToken && !uniqueMap.has(cred.reference)) {
      uniqueMap.set(cred.reference, cred.cancelToken);
    }
  }

  const entries = Array.from(uniqueMap.entries());
  const snapshots = await Promise.all(
    entries.map(([ref]) => db.collection("bookings").doc(ref).get())
  );

  const results: PublicBooking[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const [, rawToken] = entries[i]!;
    const snap = snapshots[i]!;
    if (!snap.exists || !snap.data()) {
      continue;
    }
    const data = snap.data()!;
    if (getBookingOwnerUid(data)) {
      continue;
    }
    const expectedHash =
      typeof data.cancelTokenHash === "string"
        ? data.cancelTokenHash
        : typeof data.guestCancelTokenHash === "string"
          ? data.guestCancelTokenHash
          : "";
    if (!expectedHash || !timingSafeEqualHex(hashToken(rawToken), expectedHash)) {
      continue;
    }
    results.push(toPublicBooking(data));
  }

  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface CancelBookingParams {
  reference: string;
  userId: string | null;
  cancelToken?: string | null;
}

export async function cancelBooking(
  db: FirestoreLike,
  params: CancelBookingParams
): Promise<CancelBookingResponse> {
  const bookingRefDoc = db.collection("bookings").doc(params.reference);

  return db.runTransaction(async (tx) => {
    const bookingSnap = await tx.get(bookingRefDoc);
    if (!bookingSnap.exists || !bookingSnap.data()) {
      throw new NotFoundError("Booking not found.");
    }

    const bookingData = bookingSnap.data()!;
    const ownerUid = getBookingOwnerUid(bookingData);

    if (ownerUid) {
      if (!params.userId) {
        throw new AuthError(
          "Please sign in to the account that created this booking to cancel it.",
          401,
          "AUTH_REQUIRED"
        );
      }
      if (params.userId !== ownerUid) {
        throw new ForbiddenError("Only the booking owner can cancel this reservation.");
      }
    } else {
      const expectedHash =
        typeof bookingData.cancelTokenHash === "string"
          ? bookingData.cancelTokenHash
          : typeof bookingData.guestCancelTokenHash === "string"
            ? bookingData.guestCancelTokenHash
            : "";
      const providedToken = typeof params.cancelToken === "string" ? params.cancelToken : "";
      if (!expectedHash || !providedToken || !timingSafeEqualHex(hashToken(providedToken), expectedHash)) {
        throw new ForbiddenError("Valid guest cancellation token is required to cancel this booking.");
      }
    }

    // Idempotency: repeated cancellation never restores extra seats
    if (String(bookingData.status ?? "").toLowerCase() === "cancelled") {
      return {
        booking: toPublicBooking(bookingData),
        alreadyCancelled: true,
        restoredSeat: false,
      };
    }

    const eventId = String(bookingData.eventId ?? "");
    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await tx.get(eventRef);

    const nowIso = new Date().toISOString();
    tx.update(bookingRefDoc, {
      status: "cancelled",
      cancelledAt: nowIso,
      updatedAt: nowIso,
    });

    let restoredSeat = false;
    if (eventSnap.exists && eventSnap.data()) {
      const eventData = eventSnap.data()!;
      const available = Number(eventData.availableSeats ?? 0);
      const total = Number(eventData.totalSeats ?? available + 1);
      const nextAvailable = Math.min(total, available + 1);
      tx.update(eventRef, {
        availableSeats: nextAvailable,
        lastBookingRef: params.reference,
      });
      restoredSeat = nextAvailable > available;
    }

    const updatedBooking = toPublicBooking({
      ...bookingData,
      status: "cancelled",
      cancelledAt: nowIso,
      updatedAt: nowIso,
    });

    return {
      booking: updatedBooking,
      alreadyCancelled: false,
      restoredSeat,
    };
  });
}
