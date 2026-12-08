import type { EventItem } from "@/types/seatspot";

export const SEEDED_EVENTS: EventItem[] = [
  {
    id: "evt-design-systems-2027",
    title: "Design Systems in Practice",
    description:
      "Hands-on session covering design tokens, accessible component APIs, and cross-team governance for scaling product UI.",
    dateTime: "Thu, Jan 14, 2027 · 6:00 PM",
    venue: "Civic Studio, Hall B",
    category: "Design & UI",
    totalSeats: 40,
    availableSeats: 12,
    sortOrder: 1,
  },
  {
    id: "evt-typescript-patterns-2027",
    title: "TypeScript Architecture Workshop",
    description:
      "Deep dive into domain modeling, strict API contracts, discriminated unions, and runtime validation across full-stack TypeScript.",
    dateTime: "Tue, Jan 19, 2027 · 2:00 PM",
    venue: "Foundry Lab, Room 3",
    category: "Engineering",
    totalSeats: 16,
    availableSeats: 1,
    sortOrder: 2,
  },
  {
    id: "evt-web-accessibility-2027",
    title: "Accessible Interfaces Clinic",
    description:
      "Practical workshop on keyboard navigation, focus management, screen reader ergonomics, and WCAG 2.2 compliance patterns.",
    dateTime: "Thu, Jan 28, 2027 · 5:30 PM",
    venue: "Harbor Pavilion, West Wing",
    category: "Accessibility",
    totalSeats: 25,
    availableSeats: 7,
    sortOrder: 3,
  },
  {
    id: "evt-distributed-systems-2027",
    title: "Distributed Systems Roundtable",
    description:
      "Interactive peer discussion on consensus trade-offs, idempotency keys, optimistic concurrency, and resilient transaction design.",
    dateTime: "Wed, Feb 3, 2027 · 6:30 PM",
    venue: "Meridian Library, Auditorium",
    category: "Systems",
    totalSeats: 30,
    availableSeats: 0,
    sortOrder: 4,
  },
];
