"use client";

import { CalendarDays, LogIn, LogOut, Ticket, UserPlus } from "lucide-react";

export type ActiveTab = "events" | "bookings";

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  confirmedBookingsCount: number;
  userEmail: string | null;
  authLoading: boolean;
  onOpenAuth: (mode: "signin" | "signup") => void;
  onSignOut: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  confirmedBookingsCount,
  userEmail,
  authLoading,
  onOpenAuth,
  onSignOut,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab("events")}
            className="flex items-center gap-2.5 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-base font-semibold tracking-tight text-slate-900">
                SeatSpot
              </span>
              <span className="block text-xs text-slate-500">Live Seat Reservations</span>
            </div>
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onSelectTab("events")}
            aria-current={activeTab === "events" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              activeTab === "events"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Events
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("bookings")}
            aria-current={activeTab === "bookings" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              activeTab === "bookings"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            My Bookings
            {confirmedBookingsCount > 0 && (
              <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                {confirmedBookingsCount}
              </span>
            )}
          </button>
        </nav>

        <div className="flex items-center gap-2">
          {authLoading ? (
            <div className="h-8 w-36 animate-pulse rounded-lg bg-slate-200" aria-hidden="true" />
          ) : userEmail ? (
            <div className="flex items-center gap-2">
              <span
                className="hidden max-w-44 truncate rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 sm:inline-block"
                title={userEmail}
              >
                {userEmail}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth("signin")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("signup")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Create Account
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
