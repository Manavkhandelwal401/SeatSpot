"use client";

import { Calendar, MapPin, Users } from "lucide-react";
import { formatAvailabilityLabel, formatEventDateTime } from "@/lib/format";
import type { EventItem } from "@/types/seatspot";

interface EventCardProps {
  event: EventItem;
  onBook: (event: EventItem, triggerEl: HTMLButtonElement | null) => void;
}

export function EventCard({ event, onBook }: EventCardProps) {
  const isSoldOut = event.availableSeats <= 0;
  const isLastSeat = event.availableSeats === 1;
  const availabilityLabel = formatAvailabilityLabel(event.availableSeats, event.totalSeats);

  const badgeClasses = isSoldOut
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : isLastSeat
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            {event.category}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClasses}`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {availabilityLabel}
          </span>
        </div>

        <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
          {event.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{event.description}</p>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <dl className="space-y-2 text-sm text-slate-600">
          <div className="flex items-start gap-2">
            <dt className="sr-only">Date and time</dt>
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <dd>{formatEventDateTime(event.dateTime)}</dd>
          </div>
          <div className="flex items-start gap-2">
            <dt className="sr-only">Venue</dt>
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <dd>{event.venue}</dd>
          </div>
        </dl>

        <div className="mt-5">
          <button
            type="button"
            disabled={isSoldOut}
            onClick={(e) => onBook(event, e.currentTarget)}
            className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              isSoldOut
                ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                : "bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800"
            }`}
          >
            {isSoldOut ? "Sold Out" : "Book 1 Seat"}
          </button>
        </div>
      </div>
    </article>
  );
}
