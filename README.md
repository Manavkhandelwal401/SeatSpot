# SeatSpot

**Live Demo:** https://seatspot-kappa.vercel.app

Live single-seat event reservation web application backed by Cloud Firestore, Firebase Admin transactions, optional Email/Password Firebase Auth, and strict Firestore security rules.

## Features Implemented

1. **Public Events & Shared Live Inventory**
   - Four idempotently seeded upcoming events in Cloud Firestore (never resets existing seat counts on restart):
     - *Design Systems in Practice* (`12 of 40 seats`)
     - *TypeScript Architecture Workshop* (`Last seat · 1 seat left`)
     - *Accessible Interfaces Clinic* (`7 of 25 seats`)
     - *Distributed Systems Roundtable* (`Sold out · 0 seats left`, booking disabled)
   - Responsive light-theme UI (1-column mobile, 2-column desktop), loading skeletons, empty states, and retryable error states (never silently falls back to `localStorage`).

2. **Single-Seat Booking Flow**
   - Keyboard-accessible modal with focus management, Escape-to-close, labelled `Full name` and `Email address` inputs, inline client & server validation, disabled submit button while saving, and input preservation on temporary errors.
   - Atomic Firestore transaction creating the booking (`SS-XXXXXX`), decrementing `availableSeats` by `1`, writing attendee PII to an isolated private subcollection, and enforcing duplicate-submission protection via `idempotencyKey`.
   - HTTP `409 Conflict` race-condition protection refreshes availability to `Sold out` if another browser takes the last seat.

3. **My Bookings & Two-Step Cancellation**
   - Displays reservations for signed-in users (fetched from Firestore via verified ID token) and guests (non-personal `{ reference, cancelToken }` credentials kept in browser `localStorage`).
   - Inline **Cancel Booking → Confirm Cancel / Keep Booking** prompt; confirming marks the booking `Cancelled` and restores `+1` seat atomically. Repeated cancellations are idempotent and never add extra seats.

4. **Optional Email/Password Accounts (Firebase Auth)**
   - Optional Sign In / Create Account / Sign Out in the header (Email/Password only; no Google sign-in; passwords are never stored in SeatSpot app data).

5. **Privacy & Security Safeguards**
   - Attendee names and emails are isolated in `bookings/{reference}/private/attendee` and never returned in API responses, server logs, or `localStorage`.
   - `firestore.rules` enforces default-deny, atomic seat updates tied to valid bookings, terminal cancellation locking, and owner-only booking queries.

## Setup

1. Copy `.env.example` to `.env.local` and fill in your Firebase Admin & Web SDK credentials (or point `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` to the Firebase Emulator Suite).
2. In Firebase Console:
   - Enable **Cloud Firestore**.
   - Optionally enable **Authentication → Sign-in method → Email/Password** for account sign-in/sign-up (guest booking works immediately without it).
3. Deploy Firestore rules & indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
4. Run locally:
   ```bash
   npm install
   npm run dev
   ```

## Verification

```bash
npm run typecheck
npm test
npm run build
```
