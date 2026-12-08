export type BookingStatus = "Confirmed" | "Cancelled";

export interface EventItem {
  id: string;
  title: string;
  description: string;
  dateTime: string;
  venue: string;
  category: string;
  totalSeats: number;
  availableSeats: number;
  sortOrder: number;
}

export interface PublicBooking {
  reference: string;
  eventId: string;
  eventTitle: string;
  eventDateTime: string;
  eventVenue: string;
  seatCount: 1;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
  ownershipType: "account" | "guest";
}

export interface GuestBookingCredential {
  reference: string;
  cancelToken: string;
}

export interface CreateBookingRequest {
  eventId: string;
  fullName: string;
  email: string;
  idempotencyKey: string;
}

export interface CreateBookingResponse {
  booking: PublicBooking;
  cancelToken: string | null;
  updatedAvailableSeats: number;
  idempotentReplay: boolean;
}

export interface CancelBookingResponse {
  booking: PublicBooking;
  alreadyCancelled: boolean;
  restoredSeat: boolean;
}
