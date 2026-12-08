export function formatEventDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatAvailabilityLabel(availableSeats: number, totalSeats: number): string {
  if (availableSeats <= 0) {
    return "Sold out · 0 seats left";
  }
  if (availableSeats === 1) {
    return "Last seat · 1 seat left";
  }
  return `${availableSeats} of ${totalSeats} seats`;
}
