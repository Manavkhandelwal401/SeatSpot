import { describe, expect, it } from "vitest";
import { AuthError, ConflictError, ForbiddenError, SoldOutError } from "@/lib/server/errors";
import {
  cancelBooking,
  createBooking,
  ensureSeededEvents,
  listEvents,
  listUserBookings,
  lookupGuestBookings,
  type CollectionRefLike,
  type DocRefLike,
  type DocSnapshotLike,
  type FirestoreLike,
  type QueryLike,
  type QuerySnapshotLike,
  type TransactionLike,
} from "@/lib/server/firestore-service";
import { validateBookingPayload } from "@/lib/validation";

const docPathMap = new WeakMap<DocRefLike, string>();

/**
 * In-memory Firestore implementation with serialized atomic transactions
 * so concurrency/race-condition tests exercise real transactional semantics.
 */
class InMemoryFirestore implements FirestoreLike {
  public readonly store = new Map<string, Record<string, unknown>>();
  private txChain: Promise<unknown> = Promise.resolve();

  private makeDocRef(path: string): DocRefLike {
    const id = path.split("/").pop() ?? "";
    const ref: DocRefLike = {
      id,
      get: async (): Promise<DocSnapshotLike> => {
        const data = this.store.get(path);
        return {
          exists: data !== undefined,
          id,
          data: () => (data ? structuredClone(data) : undefined),
        };
      },
      collection: (subPath: string) => this.makeCollectionRef(`${path}/${subPath}`),
    };
    docPathMap.set(ref, path);
    return ref;
  }

  private makeQuery(
    collectionPath: string,
    filters: Array<{ field: string; value: unknown }> = [],
    order?: { field: string; dir: "asc" | "desc" }
  ): QueryLike {
    return {
      where: (fieldPath: string, _op: "==", value: unknown) =>
        this.makeQuery(collectionPath, [...filters, { field: fieldPath, value }], order),
      orderBy: (fieldPath: string, directionStr: "asc" | "desc" = "asc") =>
        this.makeQuery(collectionPath, filters, { field: fieldPath, dir: directionStr }),
      get: async (): Promise<QuerySnapshotLike> => {
        const prefix = `${collectionPath}/`;
        const docs: DocSnapshotLike[] = [];
        for (const [docPath, rawData] of this.store.entries()) {
          if (!docPath.startsWith(prefix)) continue;
          const rest = docPath.slice(prefix.length);
          if (rest.includes("/")) continue;

          const matches = filters.every((f) => rawData[f.field] === f.value);
          if (!matches) continue;

          docs.push({
            exists: true,
            id: rest,
            data: () => structuredClone(rawData),
          });
        }

        if (order) {
          docs.sort((a, b) => {
            const valA = a.data()?.[order.field];
            const valB = b.data()?.[order.field];
            const cmp =
              typeof valA === "number" && typeof valB === "number"
                ? valA - valB
                : String(valA ?? "").localeCompare(String(valB ?? ""));
            return order.dir === "desc" ? -cmp : cmp;
          });
        }

        return { docs };
      },
    };
  }

  private makeCollectionRef(collectionPath: string): CollectionRefLike {
    const baseQuery = this.makeQuery(collectionPath);
    return {
      ...baseQuery,
      doc: (documentPath?: string) => {
        const id = documentPath ?? `auto_${Math.random().toString(36).slice(2, 10)}`;
        return this.makeDocRef(`${collectionPath}/${id}`);
      },
    };
  }

  collection(collectionPath: string): CollectionRefLike {
    return this.makeCollectionRef(collectionPath);
  }

  async runTransaction<T>(
    updateFunction: (transaction: TransactionLike) => Promise<T>
  ): Promise<T> {
    const run = async (): Promise<T> => {
      await Promise.resolve();
      const staging = new Map(this.store);
      let wrote = false;

      const tx: TransactionLike = {
        get: async (docRef: DocRefLike): Promise<DocSnapshotLike> => {
          if (wrote) {
            throw new Error("Firestore transaction violation: reads must precede writes");
          }
          const path = docPathMap.get(docRef) ?? docRef.id;
          const data = staging.get(path);
          return {
            exists: data !== undefined,
            id: docRef.id,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set: (docRef: DocRefLike, data: Record<string, unknown>) => {
          wrote = true;
          const path = docPathMap.get(docRef) ?? docRef.id;
          staging.set(path, structuredClone(data));
        },
        update: (docRef: DocRefLike, data: Record<string, unknown>) => {
          wrote = true;
          const path = docPathMap.get(docRef) ?? docRef.id;
          const prev = staging.get(path);
          if (!prev) {
            throw new Error(`Document ${path} does not exist`);
          }
          staging.set(path, { ...prev, ...structuredClone(data) });
        },
      };

      const result = await updateFunction(tx);
      this.store.clear();
      for (const [k, v] of staging.entries()) {
        this.store.set(k, v);
      }
      return result;
    };

    const next = this.txChain.then(run, run);
    this.txChain = next.catch(() => undefined);
    return next;
  }
}

describe("SeatSpot validation", () => {
  it("validates and normalizes valid booking payloads", () => {
    const res = validateBookingPayload({
      eventId: "evt-design-systems-2027",
      fullName: "  Ada Lovelace  ",
      email: "  ADA@EXAMPLE.COM ",
      idempotencyKey: "12345678-abcd-ef01",
    });

    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.data.fullName).toBe("Ada Lovelace");
      expect(res.data.email).toBe("ada@example.com");
    }
  });

  it("rejects invalid name and email with field errors", () => {
    const res = validateBookingPayload({
      eventId: "evt-design-systems-2027",
      fullName: "A",
      email: "not-an-email",
      idempotencyKey: "short",
    });

    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.errors.fullName).toBeDefined();
      expect(res.errors.email).toBeDefined();
      expect(res.errors.idempotencyKey).toBeDefined();
    }
  });
});

describe("SeatSpot Firestore transactions & security invariants", () => {
  it("seeds the 4 events idempotently without resetting seat counts on restart", async () => {
    const db = new InMemoryFirestore();
    const initial = await listEvents(db);

    expect(initial).toHaveLength(4);
    expect(initial.map((e) => [e.title, e.availableSeats, e.totalSeats])).toEqual([
      ["Design Systems in Practice", 12, 40],
      ["TypeScript Architecture Workshop", 1, 16],
      ["Accessible Interfaces Clinic", 7, 25],
      ["Distributed Systems Roundtable", 0, 30],
    ]);

    // Book 1 seat from Design Systems in Practice (12 -> 11)
    await createBooking(db, {
      eventId: "evt-design-systems-2027",
      fullName: "Grace Hopper",
      email: "grace@example.com",
      idempotencyKey: "idem-seed-check-1",
      userId: null,
    });

    // Re-running seed must never reset seat counts
    await ensureSeededEvents(db);

    const afterRestart = await listEvents(db);
    const designEvent = afterRestart.find((e) => e.id === "evt-design-systems-2027");
    expect(designEvent?.availableSeats).toBe(11);
  });

  it("isolates attendee PII in attendee subcollection and never exposes it in bookings or responses", async () => {
    const db = new InMemoryFirestore();
    const result = await createBooking(db, {
      eventId: "evt-web-accessibility-2027",
      fullName: "Margaret Hamilton",
      email: "margaret@nasa.example",
      idempotencyKey: "idem-pii-test-1",
      userId: "user-123",
    });

    expect(result.booking.reference).toMatch(/^SS-[A-Z0-9]{6}$/);
    expect(result.booking.seatCount).toBe(1);
    expect(result.booking.status).toBe("Confirmed");
    expect(result.cancelToken).toBeNull();

    const serializedResp = JSON.stringify(result);
    expect(serializedResp).not.toContain("Margaret Hamilton");
    expect(serializedResp).not.toContain("margaret@nasa.example");

    const bookingDoc = db.store.get(`bookings/${result.booking.reference}`);
    expect(bookingDoc).toBeDefined();
    expect(JSON.stringify(bookingDoc)).not.toContain("Margaret Hamilton");
    expect(JSON.stringify(bookingDoc)).not.toContain("margaret@nasa.example");

    const privateDoc = db.store.get(`bookings/${result.booking.reference}/attendee/details`);
    expect(privateDoc).toMatchObject({
      attendeeName: "Margaret Hamilton",
      attendeeEmail: "margaret@nasa.example",
    });
  });

  it("deduplicates repeated submissions using the same idempotencyKey", async () => {
    const db = new InMemoryFirestore();

    const first = await createBooking(db, {
      eventId: "evt-design-systems-2027",
      fullName: "Alan Turing",
      email: "alan@example.com",
      idempotencyKey: "idem-retry-12345",
      userId: "uid-alan",
    });

    const second = await createBooking(db, {
      eventId: "evt-design-systems-2027",
      fullName: "Alan Turing",
      email: "alan@example.com",
      idempotencyKey: "idem-retry-12345",
      userId: "uid-alan",
    });

    expect(first.idempotentReplay).toBe(false);
    expect(second.idempotentReplay).toBe(true);
    expect(second.booking.reference).toBe(first.booking.reference);

    const events = await listEvents(db);
    expect(events.find((e) => e.id === "evt-design-systems-2027")?.availableSeats).toBe(11);
  });

  it("rejects mismatched reuse of an idempotencyKey with ConflictError", async () => {
    const db = new InMemoryFirestore();
    await createBooking(db, {
      eventId: "evt-design-systems-2027",
      fullName: "Alan Turing",
      email: "alan@example.com",
      idempotencyKey: "idem-shared-key-1",
      userId: null,
    });

    await expect(
      createBooking(db, {
        eventId: "evt-web-accessibility-2027",
        fullName: "Alan Turing",
        email: "alan@example.com",
        idempotencyKey: "idem-shared-key-1",
        userId: null,
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("protects against last-seat race conditions and sold-out events", async () => {
    const db = new InMemoryFirestore();
    await ensureSeededEvents(db);

    await expect(
      createBooking(db, {
        eventId: "evt-distributed-systems-2027",
        fullName: "Leslie Lamport",
        email: "leslie@example.com",
        idempotencyKey: "idem-soldout-1",
        userId: null,
      })
    ).rejects.toBeInstanceOf(SoldOutError);

    const outcomes = await Promise.allSettled([
      createBooking(db, {
        eventId: "evt-typescript-patterns-2027",
        fullName: "Browser One",
        email: "one@example.com",
        idempotencyKey: "idem-race-browser-1",
        userId: null,
      }),
      createBooking(db, {
        eventId: "evt-typescript-patterns-2027",
        fullName: "Browser Two",
        email: "two@example.com",
        idempotencyKey: "idem-race-browser-2",
        userId: null,
      }),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0]?.status === "rejected") {
      expect(rejected[0].reason).toBeInstanceOf(SoldOutError);
      expect((rejected[0].reason as SoldOutError).status).toBe(409);
    }

    const events = await listEvents(db);
    expect(events.find((e) => e.id === "evt-typescript-patterns-2027")?.availableSeats).toBe(0);
  });

  it("enforces owner-only lookup and idempotent +1 seat restoration on cancellation", async () => {
    const db = new InMemoryFirestore();

    const guestBooking = await createBooking(db, {
      eventId: "evt-typescript-patterns-2027",
      fullName: "Guest User",
      email: "guest@example.com",
      idempotencyKey: "idem-guest-cancel-1",
      userId: null,
    });
    expect(guestBooking.cancelToken).toBeTruthy();

    const accountBooking = await createBooking(db, {
      eventId: "evt-design-systems-2027",
      fullName: "Account User",
      email: "acct@example.com",
      idempotencyKey: "idem-acct-cancel-1",
      userId: "uid-owner",
    });

    const ownerBookings = await listUserBookings(db, "uid-owner");
    expect(ownerBookings.map((b) => b.reference)).toEqual([accountBooking.booking.reference]);

    const guestLookup = await lookupGuestBookings(db, [
      { reference: guestBooking.booking.reference, cancelToken: guestBooking.cancelToken! },
      { reference: guestBooking.booking.reference, cancelToken: "wrong-token-value-123456" },
      { reference: accountBooking.booking.reference, cancelToken: guestBooking.cancelToken! },
    ]);
    expect(guestLookup.map((b) => b.reference)).toEqual([guestBooking.booking.reference]);

    await expect(
      cancelBooking(db, {
        reference: guestBooking.booking.reference,
        userId: null,
        cancelToken: "invalid-token",
      })
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      cancelBooking(db, {
        reference: accountBooking.booking.reference,
        userId: null,
      })
    ).rejects.toBeInstanceOf(AuthError);

    await expect(
      cancelBooking(db, {
        reference: accountBooking.booking.reference,
        userId: "uid-someone-else",
      })
    ).rejects.toBeInstanceOf(ForbiddenError);

    const cancelFirst = await cancelBooking(db, {
      reference: guestBooking.booking.reference,
      userId: null,
      cancelToken: guestBooking.cancelToken!,
    });
    expect(cancelFirst.booking.status).toBe("Cancelled");
    expect(cancelFirst.alreadyCancelled).toBe(false);
    expect(cancelFirst.restoredSeat).toBe(true);

    const cancelRepeat = await cancelBooking(db, {
      reference: guestBooking.booking.reference,
      userId: null,
      cancelToken: guestBooking.cancelToken!,
    });
    expect(cancelRepeat.booking.status).toBe("Cancelled");
    expect(cancelRepeat.alreadyCancelled).toBe(true);
    expect(cancelRepeat.restoredSeat).toBe(false);

    const events = await listEvents(db);
    expect(events.find((e) => e.id === "evt-typescript-patterns-2027")?.availableSeats).toBe(1);
  });
});
