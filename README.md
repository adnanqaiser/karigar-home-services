# Karigar Home Services — Booking & Job Management Platform

A full-stack home services booking and job management platform built with **Next.js (App Router)**, **TypeScript**, **Prisma ORM**, **PostgreSQL**, **Zod**, **Vitest**, and **Tailwind CSS**, featuring strict server-side Role-Based Access Control (RBAC) and database-level double-booking protection.

---

## Exact Project File Paths (Review Reference)

- **Database Schema & Partial Unique Index:** `prisma/schema.prisma`
- **Deterministic Seed Script (20 workers, 10 services, 6 areas, 100 bookings):** `prisma/seed.ts`
- **Centralized RBAC Permission Helper:** `lib/permissions.ts`
- **Booking Engine (Validation, Concurrency Lock, Cancel & Reschedule):** `lib/booking-service.ts`
- **Timezone Helpers (UTC Storage & Asia/Karachi PKT Display):** `lib/time.ts`
- **JWT Session Utilities & Prisma Client:** `lib/jwt.ts`, `lib/prisma.ts`
- **API Routes:**
  - `app/api/auth/login/route.ts` & `app/api/auth/logout/route.ts`
  - `app/api/availability/route.ts` (Genuinely free future slots in PKT)
  - `app/api/bookings/route.ts` (`POST` create booking with `409 Conflict` on race condition)
  - `app/api/bookings/[id]/route.ts` (`PATCH` cancel or reschedule booking)
  - `app/api/customer/bookings/route.ts`, `app/api/worker/jobs/route.ts`, `app/api/office/overview/route.ts`
- **Frontend Role Dashboards & Booking UI:**
  - `app/login/page.tsx`
  - `app/customer/page.tsx` & `components/CustomerBookingPortal.tsx`
  - `app/worker/page.tsx` & `app/office/page.tsx`
- **Automated Concurrency Test Suite:** `tests/booking-concurrency.test.ts`

---

## Double-Booking Protection & Timezone Architecture (Task 02)

1. **PostgreSQL Partial Unique Index (`Booking_active_worker_start_idx`)**
   - Enforced directly in PostgreSQL on `(workerId, startTimeUtc) WHERE status != 'CANCELLED'`.
   - **Why this choice:** Application-level `SELECT` checks alone suffer from race conditions when multiple customers click "Confirm Booking" simultaneously. With a partial unique index at the database level, concurrent inserts collide inside PostgreSQL, Prisma surfaces `P2002`, and our booking service converts it into a clean `409 Conflict` response—while cancelling or moving a booking immediately frees the slot without deleting historical audit records.

2. **UTC Storage & Pakistan Standard Time (`Asia/Karachi`, PKT) Display**
   - Every booking stores `startTimeUtc` and `endTimeUtc` as UTC `DateTime` values in PostgreSQL, while `lib/time.ts` converts user-selected PKT slots (`09:00 AM`, `11:30 AM`, `02:30 PM`, `05:00 PM` PKT) to UTC on write and formats timestamps in `Asia/Karachi` on display.
   - Past dates and already-started time slots are rejected in both `/api/availability` and `createProtectedBooking()`.

3. **Automated 10-Request Concurrency Test (`npx vitest run`)**
   - `tests/booking-concurrency.test.ts` fires 10 simultaneous booking requests via `Promise.allSettled()` for the exact same worker, date, and slot, asserting that **exactly 1 succeeds** and **9 fail with `409 Conflict`**, followed by cancellation slot-release and past-date rejection checks.

---

## Role-Based Access Control (RBAC) Matrix (Task 01)

| Route / Endpoint | `CUSTOMER` | `WORKER` | `OFFICE` | Unauthenticated |
| :--- | :---: | :---: | :---: | :---: |
| `/login` & `/api/auth/login` | Allowed | Allowed | Allowed | Allowed |
| `/customer` (Page) | **Allowed** | Redirect `/login` | Redirect `/login` | Redirect `/login` |
| `/worker` (Page) | Redirect `/login` | **Allowed** | Redirect `/login` | Redirect `/login` |
| `/office` (Page) | Redirect `/login` | Redirect `/login` | **Allowed** | Redirect `/login` |
| `GET /api/customer/bookings` | **200 OK** | `403 Forbidden` | `403 Forbidden` | `401 Unauthorized` |
| `GET /api/worker/jobs` | `403 Forbidden` | **200 OK** | `403 Forbidden` | `401 Unauthorized` |
| `GET /api/office/overview` | `403 Forbidden` | `403 Forbidden` | **200 OK** | `401 Unauthorized` |

---

## Local Setup & Running Tests

1. **Install dependencies & generate Prisma client:**
   ```bash
   npm install
   npx prisma generate
   ```
2. **Push schema, create partial unique index & seed database:**
   ```bash
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
3. **Run concurrency & slot-protection tests:**
   ```bash
   npx vitest run
   ```
4. **Start development server:**
   ```bash
   npm run dev
   ```

### Demo Accounts (Password: `Karigar@123`)
- **Customer:** `customer@karigar.pk`
- **Worker:** `worker@karigar.pk`
- **Office Admin:** `office@karigar.pk`
