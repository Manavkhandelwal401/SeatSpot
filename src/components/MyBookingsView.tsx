"use client";

import { useState } from "react";
import {
  AlertCircle,
  Calendar,
  Loader2,
  MapPin,
  RefreshCw,
  Ticket,
} from "lucide-react";
import { formatEventDateTime } from "@/lib/format";
import type { PublicBooking } from "@/types/seatspot";

interface MyBookingsViewProps {
  bookings: PublicBooking[];
  loading: boolean;
  error: string | null;
  isSignedIn: boolean;
  onRetry: () => void;
  onBrowseEvents: () => void;
  onCancelBooking: (reference: string) => Promise<void>;
}

export function MyBookingsView({
  bookings,
  loading,
  error,
  isSignedIn,
  onRetry,
  onBrowseEvents,
  onCancelBooking,
}: MyBookingsViewProps) {
  const [confirmingRef, setConfirmingRef] = useState<string | null>(null);
  const [cancellingRef, setCancellingRef] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<{ reference: string; message: string } | null>(null);

  async function handleConfirmCancel(reference: string) {
    setCancelError(null);
    setCancellingRef(reference);
    try {
      await onCancelBooking(reference);
      setConfirmingRef(null);
    } catch (err) {
      setCancelError({
        reference,
        message:
          err instanceof Error ? err.message : "Could not cancel booking. Please try again.",
      });
    } finally {
      setCancellingRef(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Loading reservations" aria-busy="true">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-28 animate-pulse rounded bg-slate-200" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-slate-200" />
            </div>
            <div className="mt-4 h-6 w-2/3 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">
          Unable to load your bookings
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try Again
        </button>
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Ticket className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">No reservations yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          {isSignedIn
            ? "You don't have any seat reservations linked to your account yet."
            : "Guest booking references created in this browser will appear here automatically."}
        </p>
        <button
          type="button"
          onClick={onBrowseEvents}
          className="mt-5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          Browse Upcoming Events
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bookings.map((booking) => {
        const isConfirmed = booking.status === "Confirmed";
        const isConfirmingThis = confirmingRef === booking.reference;
        const isCancellingThis = cancellingRef === booking.reference;
        const rowError =
          cancelError?.reference === booking.reference ? cancelError.message : null;

        return (
          <article
            key={booking.reference}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold tracking-wider text-slate-900">
                    {booking.reference}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isConfirmed
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"
                    }`}
                  >
                    {booking.status}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    1 seat
                  </span>
                </div>
                <h3 className="mt-2 text-base font-semibold text-slate-900">
                  {booking.eventTitle}
                </h3>
              </div>

              <span className="text-xs font-medium text-slate-500">
                {booking.ownershipType === "account" ? "Verified account" : "Browser guest pass"}
              </span>
            </div>

            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <dd>{formatEventDateTime(booking.eventDateTime)}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <dd>{booking.eventVenue}</dd>
              </div>
            </dl>

            {rowError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{rowError}</span>
              </div>
            )}

            {isConfirmed && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                {isConfirmingThis ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                    <p className="text-xs font-medium text-amber-900 sm:text-sm">
                      Cancel this reservation and release 1 seat back to the event?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isCancellingThis}
                        onClick={() => {
                          setConfirmingRef(null);
                          setCancelError(null);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
                      >
                        Keep Booking
                      </button>
                      <button
                        type="button"
                        disabled={isCancellingThis}
                        onClick={() => handleConfirmCancel(booking.reference)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isCancellingThis && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        )}
                        {isCancellingThis ? "Cancelling…" : "Confirm Cancel"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelError(null);
                      setConfirmingRef(booking.reference);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
