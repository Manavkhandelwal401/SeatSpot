"use client";

export function EventsSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-6 md:grid-cols-2"
      aria-label="Loading upcoming events"
      aria-busy="true"
    >
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="h-5 w-24 animate-pulse rounded-full bg-slate-200" />
              <div className="h-5 w-32 animate-pulse rounded-full bg-slate-200" />
            </div>
            <div className="mt-4 h-6 w-3/4 animate-pulse rounded-lg bg-slate-200" />
            <div className="mt-3 space-y-2">
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="space-y-2">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="mt-5 h-10 w-full animate-pulse rounded-xl bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
