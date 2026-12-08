"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { AlertCircle, CalendarX2, RefreshCw, ShieldCheck } from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { BookingModal } from "@/components/BookingModal";
import { EventCard } from "@/components/EventCard";
import { EventsSkeleton } from "@/components/EventsSkeleton";
import { Header, type ActiveTab } from "@/components/Header";
import { MyBookingsView } from "@/components/MyBookingsView";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { getGuestCancelToken, readGuestBookingCredentials } from "@/lib/guest-storage";
import type {
  CancelBookingResponse,
  EventItem,
  PublicBooking,
} from "@/types/seatspot";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("events");

  // Events state (loaded exclusively from Cloud Firestore via server API — never localStorage)
  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  // Auth state (optional Email/Password Firebase Auth)
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup" | null>(null);

  // Bookings state
  const [bookings, setBookings] = useState<PublicBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  // Booking modal state + focus restoration ref
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Listen to Firebase Auth state if configured
  useEffect(() => {
    const auth = getFirebaseClientAuth();
    if (!auth) {
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser((prev) => {
        if ((prev?.uid ?? null) !== (nextUser?.uid ?? null)) {
          setBookings([]);
          setBookingsError(null);
        }
        return nextUser;
      });
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const getAuthToken = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }, [user]);

  const fetchEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError(null);
    try {
      const response = await fetch("/api/events", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as {
        events?: EventItem[];
        error?: string;
      } | null;

      if (!response.ok || !data?.events) {
        throw new Error(
          data?.error ?? "Unable to load live event availability from Cloud Firestore."
        );
      }

      setEvents(data.events);
    } catch (err) {
      setEventsError(
        err instanceof Error
          ? err.message
          : "Unable to load live event availability. Please try again."
      );
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const fetchBookings = useCallback(async () => {
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      if (user) {
        const token = await user.getIdToken();
        const response = await fetch("/api/bookings", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = (await response.json().catch(() => null)) as {
          bookings?: PublicBooking[];
          error?: string;
        } | null;

        if (!response.ok || !data?.bookings) {
          throw new Error(data?.error ?? "Unable to load your account bookings.");
        }
        setBookings(data.bookings);
      } else {
        const credentials = readGuestBookingCredentials();
        if (credentials.length === 0) {
          setBookings([]);
          return;
        }

        const response = await fetch("/api/bookings/guest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credentials }),
          cache: "no-store",
        });
        const data = (await response.json().catch(() => null)) as {
          bookings?: PublicBooking[];
          error?: string;
        } | null;

        if (!response.ok || !data?.bookings) {
          throw new Error(data?.error ?? "Unable to load your browser bookings.");
        }
        setBookings(data.bookings);
      }
    } catch (err) {
      setBookingsError(
        err instanceof Error ? err.message : "Unable to load bookings. Please try again."
      );
    } finally {
      setBookingsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    if (!authLoading) {
      void fetchBookings();
    }
  }, [authLoading, fetchBookings]);

  const confirmedBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === "Confirmed").length,
    [bookings]
  );

  function handleOpenBooking(event: EventItem, triggerEl: HTMLButtonElement | null) {
    lastTriggerRef.current = triggerEl;
    setSelectedEvent(event);
  }

  function handleCloseBookingModal() {
    setSelectedEvent(null);
    // Restore focus to the button that opened the modal
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }

  function handleBookingConfirmed(booking: PublicBooking, updatedAvailableSeats: number) {
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === booking.eventId ? { ...ev, availableSeats: updatedAvailableSeats } : ev
      )
    );
    setBookings((prev) => {
      const exists = prev.some((b) => b.reference === booking.reference);
      return exists ? prev : [booking, ...prev];
    });
  }

  function handleSoldOutConflict(eventId: string) {
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, availableSeats: 0 } : ev))
    );
    void fetchEvents();
  }

  async function handleCancelBooking(reference: string) {
    const token = await getAuthToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const cancelToken = token ? null : getGuestCancelToken(reference);
    const response = await fetch(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
      method: "POST",
      headers,
      body: JSON.stringify(cancelToken ? { cancelToken } : {}),
    });

    const data = (await response.json().catch(() => null)) as
      | (CancelBookingResponse & { error?: string })
      | null;

    if (!response.ok || !data?.booking) {
      throw new Error(data?.error ?? "Unable to cancel this reservation. Please try again.");
    }

    setBookings((prev) =>
      prev.map((item) => (item.reference === reference ? data.booking : item))
    );

    if (data.restoredSeat) {
      void fetchEvents();
    }
  }

  async function handleSignOut() {
    setBookings([]);
    setBookingsError(null);
    const auth = getFirebaseClientAuth();
    if (auth) {
      await signOut(auth);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        confirmedBookingsCount={confirmedBookingsCount}
        userEmail={user?.email ?? null}
        authLoading={authLoading}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {activeTab === "events" ? (
          <section aria-labelledby="events-heading">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1
                  id="events-heading"
                  className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                >
                  Upcoming Events
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Reserve one seat per registration with real-time shared availability across sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchEvents()}
                disabled={eventsLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${eventsLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh Availability
              </button>
            </div>

            {eventsLoading ? (
              <EventsSkeleton />
            ) : eventsError ? (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                  <AlertCircle className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  Live inventory unavailable
                </h2>
                <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">{eventsError}</p>
                <button
                  type="button"
                  onClick={() => void fetchEvents()}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <CalendarX2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No upcoming events right now
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Check back soon for newly scheduled workshops and sessions.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {events.map((event) => (
                  <EventCard key={event.id} event={event} onBook={handleOpenBooking} />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section aria-labelledby="bookings-heading">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1
                  id="bookings-heading"
                  className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                >
                  My Bookings
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  {user
                    ? `Showing verified reservations for ${user.email}.`
                    : "Showing non-personal guest booking references stored in this browser."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchBookings()}
                disabled={bookingsLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${bookingsLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
            </div>

            <MyBookingsView
              bookings={bookings}
              loading={bookingsLoading}
              error={bookingsError}
              isSignedIn={Boolean(user)}
              onRetry={() => void fetchBookings()}
              onBrowseEvents={() => setActiveTab("events")}
              onCancelBooking={handleCancelBooking}
            />
          </section>
        )}

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>
              Attendee details are stored privately in Cloud Firestore and never placed in browser
              storage or public responses.
            </span>
          </div>
          <span>SeatSpot</span>
        </footer>
      </main>

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          userEmail={user?.email ?? null}
          getAuthToken={getAuthToken}
          onClose={handleCloseBookingModal}
          onBookingConfirmed={handleBookingConfirmed}
          onSoldOutConflict={handleSoldOutConflict}
          onViewBookings={() => setActiveTab("bookings")}
        />
      )}

      {authModalMode && (
        <AuthModal initialMode={authModalMode} onClose={() => setAuthModalMode(null)} />
      )}
    </div>
  );
}
