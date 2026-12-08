"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import { formatAvailabilityLabel, formatEventDateTime } from "@/lib/format";
import { saveGuestBookingCredential } from "@/lib/guest-storage";
import { validateEmail, validateFullName } from "@/lib/validation";
import type { CreateBookingResponse, EventItem, PublicBooking } from "@/types/seatspot";

interface BookingModalProps {
  event: EventItem;
  userEmail: string | null;
  getAuthToken: () => Promise<string | null>;
  onClose: () => void;
  onBookingConfirmed: (booking: PublicBooking, updatedAvailableSeats: number) => void;
  onSoldOutConflict: (eventId: string) => void;
  onViewBookings: () => void;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function BookingModal({
  event,
  userEmail,
  getAuthToken,
  onClose,
  onBookingConfirmed,
  onSoldOutConflict,
  onViewBookings,
}: BookingModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(userEmail ?? "");
  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSoldOutError, setIsSoldOutError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<PublicBooking | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const dialogRef = useRef<HTMLDivElement>(null);
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const doneButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fullNameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (confirmedBooking) {
      doneButtonRef.current?.focus();
    }
  }, [confirmedBooking]);

  // Keyboard accessibility: Escape to close + focus trap inside dialog
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isSubmitting) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setIsSoldOutError(false);

    const nameErr = validateFullName(fullName);
    const mailErr = validateEmail(email);
    setFullNameError(nameErr);
    setEmailError(mailErr);

    if (nameErr || mailErr) {
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch("/api/bookings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          eventId: event.id,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | (CreateBookingResponse & {
            error?: string;
            code?: string;
            fieldErrors?: Record<string, string>;
          })
        | null;

      if (response.status === 409 && payload?.code === "SOLD_OUT") {
        setIsSoldOutError(true);
        setSubmitError(
          payload.error ??
            "Sorry — another attendee just reserved the last seat. This event is now sold out."
        );
        onSoldOutConflict(event.id);
        return;
      }

      if (response.status === 400 && payload?.fieldErrors) {
        if (payload.fieldErrors.fullName) setFullNameError(payload.fieldErrors.fullName);
        if (payload.fieldErrors.email) setEmailError(payload.fieldErrors.email);
        setSubmitError(payload.error ?? "Please correct the highlighted fields.");
        idempotencyKeyRef.current = createIdempotencyKey();
        return;
      }

      if (!response.ok || !payload?.booking) {
        setSubmitError(
          payload?.error ??
            "Could not complete your booking due to a temporary issue. Your details are preserved — please try again."
        );
        return;
      }

      if (payload.cancelToken) {
        saveGuestBookingCredential({
          reference: payload.booking.reference,
          cancelToken: payload.cancelToken,
        });
      }

      setConfirmedBooking(payload.booking);
      onBookingConfirmed(payload.booking, payload.updatedAvailableSeats);
    } catch {
      setSubmitError(
        "Network error while reserving your seat. Your details are preserved — please retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyReference() {
    if (!confirmedBooking) return;
    try {
      await navigator.clipboard.writeText(confirmedBooking.reference);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        aria-describedby="booking-modal-desc"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        {confirmedBooking ? (
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    1 seat confirmed
                  </span>
                  <h2 id="booking-modal-title" className="mt-1 text-lg font-semibold text-slate-900">
                    You&apos;re on the list
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close confirmation dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p id="booking-modal-desc" className="mt-3 text-sm text-slate-600">
              Your single-seat reservation is confirmed. Keep your booking reference handy for
              check-in or cancellation.
            </p>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <span className="block text-xs font-medium uppercase tracking-wider text-slate-500">
                    Booking Reference
                  </span>
                  <span className="mt-0.5 block font-mono text-xl font-bold tracking-wider text-slate-900">
                    {confirmedBooking.reference}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyReference}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  {copiedRef ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              <dl className="mt-3 space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Event</dt>
                  <dd className="font-semibold text-slate-900">{confirmedBooking.eventTitle}</dd>
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <dd>{formatEventDateTime(confirmedBooking.eventDateTime)}</dd>
                </div>
                <div className="flex items-start gap-2 text-slate-700">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <dd>{confirmedBooking.eventVenue}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
              <span>
                {confirmedBooking.ownershipType === "account"
                  ? "This reservation is linked to your verified account."
                  : "Saved as a non-personal reference in this browser so you can view or cancel it without an account."}
              </span>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewBookings();
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                View My Bookings
              </button>
              <button
                ref={doneButtonRef}
                type="button"
                onClick={onClose}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {formatAvailabilityLabel(event.availableSeats, event.totalSeats)}
                </span>
                <h2 id="booking-modal-title" className="mt-2 text-lg font-semibold text-slate-900">
                  Reserve 1 seat
                </h2>
                <p id="booking-modal-desc" className="mt-0.5 text-sm font-medium text-slate-700">
                  {event.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close booking dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {formatEventDateTime(event.dateTime)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {event.venue}
              </span>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              {submitError && (
                <div
                  role="alert"
                  className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
                    isSoldOutError
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isSoldOutError ? "text-amber-600" : "text-rose-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium">{submitError}</p>
                    {isSoldOutError && (
                      <p className="mt-1 text-xs text-amber-800">
                        Event availability has been refreshed to Sold out.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="booking-full-name"
                  className="block text-sm font-medium text-slate-700"
                >
                  Full name
                </label>
                <input
                  ref={fullNameInputRef}
                  id="booking-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (fullNameError) {
                      setFullNameError(validateFullName(e.target.value));
                    }
                  }}
                  onBlur={() => setFullNameError(validateFullName(fullName))}
                  disabled={isSubmitting || isSoldOutError}
                  aria-invalid={Boolean(fullNameError)}
                  aria-describedby={fullNameError ? "booking-full-name-error" : undefined}
                  placeholder="Ada Lovelace"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:bg-slate-100 disabled:text-slate-500 ${
                    fullNameError ? "border-rose-400 bg-rose-50/40" : "border-slate-300 bg-white"
                  }`}
                />
                {fullNameError && (
                  <p id="booking-full-name-error" className="mt-1.5 text-xs font-medium text-rose-600">
                    {fullNameError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="booking-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>
                <input
                  id="booking-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) {
                      setEmailError(validateEmail(e.target.value));
                    }
                  }}
                  onBlur={() => setEmailError(validateEmail(email))}
                  disabled={isSubmitting || isSoldOutError}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? "booking-email-error" : "booking-email-privacy"}
                  placeholder="ada@example.com"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-600 disabled:bg-slate-100 disabled:text-slate-500 ${
                    emailError ? "border-rose-400 bg-rose-50/40" : "border-slate-300 bg-white"
                  }`}
                />
                {emailError ? (
                  <p id="booking-email-error" className="mt-1.5 text-xs font-medium text-rose-600">
                    {emailError}
                  </p>
                ) : (
                  <p id="booking-email-privacy" className="mt-1.5 text-xs text-slate-500">
                    Stored in an isolated private record — never exposed publicly or in browser storage.
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
                >
                  {isSoldOutError ? "Close" : "Cancel"}
                </button>
                {!isSoldOutError && (
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {isSubmitting ? "Confirming seat…" : "Confirm 1 Seat"}
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
