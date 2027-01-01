# Karigar Home Services — Booking & Job Management Platform

A full-stack home services booking and job management platform built with **Next.js (App Router)**, **TypeScript**, **Prisma ORM**, **PostgreSQL**, **Zod**, **Vitest**, and **Tailwind CSS**, featuring strict server-side Role-Based Access Control (RBAC), database-level double-booking protection, and transactional audit logging.

---

## Exact Project File Paths (Review Reference)

- **Database Schema & Partial Unique Index SQL:** `prisma/schema.prisma`, `prisma/sql/partial_unique_index.sql`
- **Deterministic Seed Script (20 workers, 10 services, 6 areas, 100 bookings):** `prisma/seed.ts`
- **Centralized RBAC Permission Helper:** `lib/permissions.ts`
- **Booking Engine (Validation, Concurrency Lock, Cancel & Reschedule):** `lib/booking-service.ts`
- **Transactional Job Status State Machine & Reassignment:** `lib/status-machine.ts`
- **Timezone Helpers (UTC Storage & Asia/Karachi PKT Display):** `lib/time.ts`
- **API Routes:**
  - `app/api/auth/login/route.ts` & `app/api/auth/logout/route.ts`
  - `app/api/availability/route.ts` (Genuinely free future slots in PKT)
  - `app/api/bookings/route.ts` & `app/api/bookings/[id]/route.ts`
  - `app/api/jobs/[id]/status/route.ts` (`PATCH` status transition & worker reassignment inside `prisma.$transaction`)
  - `app/api/office/jobs/route.ts` (`GET` server-side search, filters, sorting & pagination)
  - `app/api/customer/bookings/route.ts`, `app/api/worker/jobs/route.ts`, `app/api/office/overview/route.ts`
- **Frontend Role Dashboards & UI Components:**
  - `app/login/page.tsx`
  - `app/customer/page.tsx` & `components/CustomerBookingPortal.tsx`
  - `app/worker/page.tsx` & `components/WorkerJobsList.tsx` (Mobile-first worker job board)
  - `app/office/page.tsx` & `components/OfficeJobsBoard.tsx` (URL-synced filters, reassignment & activity log)
- **Automated Test Suites (`npx vitest run`):**
  - `tests/booking-concurrency.test.ts` (10-request concurrency lock, cancel slot release, past-date rejection)
  - `tests/status-and-audit.test.ts` (Allowed status transitions, `ActivityLog` audit trail, wrong-worker `403`, backward transition refusal)

---

## Office Dashboard, Job Status & Activity Log Architecture

1. **URL-Synced Server-Side Search, Filters, Sorting & Pagination (`app/office/page.tsx` & `components/OfficeJobsBoard.tsx`)**
   - All filter parameters (`q`, `status`, `areaId`, `serviceId`, `date`, `sort`, `page`) are persisted in URL query parameters (`searchParams`) and executed server-side via Prisma `where`, `orderBy`, `skip`, and `take`.

2. **Transactional Status State Machine & Atomic `ActivityLog` (`lib/status-machine.ts`)**
   - Jobs only transition along allowed paths (`PENDING -> CONFIRMED -> IN_PROGRESS -> COMPLETED`, or `CANCELLED` by Office/Customer). Invalid transitions (e.g., `COMPLETED -> PENDING`) or unauthorized worker updates are rejected by the server (`400` / `403`).
   - Every status update and worker reassignment runs inside a single `prisma.$transaction(...)` so the booking mutation and `ActivityLog` record (`actorId`, `actorRole`, `action`, `oldValue`, `newValue`, UTC `createdAt`) succeed or roll back atomically.

3. **Worker Reassignment Clash Protection**
   - Reassigning a job checks worker qualification (service + area) and active slot clashes (`status != 'CANCELLED'`), returning a clear `409 Conflict` message if the target worker is already booked.

4. **Mobile-Responsive Worker Job Board (`app/worker/page.tsx` & `components/WorkerJobsList.tsx`)**
   - Scoped strictly to the authenticated worker's profile (`where: { workerId: profile.id }`) with mobile-first card layouts and one-tap status progression buttons.

---

## Local Setup & Running Tests

```bash
npm install
npx prisma db push
npx prisma generate
npx tsx prisma/seed.ts
npx vitest run
npm run dev
```

### Demo Accounts (Password: `Karigar@123`)

- **Customer:** `customer@karigar.pk`
- **Worker:** `worker@karigar.pk`
- **Office Admin:** `office@karigar.pk`

---

## Automated Test Suite & GitHub Actions CI

- **GitHub Actions CI Pipeline (`.github/workflows/ci.yml`):** Runs on every push and pull request to `main` with a PostgreSQL 16 service container, applying `prisma/sql/partial_unique_index.sql`, typecheck (`tsc --noEmit`), lint, Vitest unit & real-database integration tests (`--no-file-parallelism`), Playwright E2E tests, and `npm run build`.
- **Passing CI Run (Green Checkmark):** https://github.com **Deliberate-Break Pull Request (Red -> Green Demo):** https://github.com **Test Levels:**
  - **Unit Tests (`tests/unit-rules.test.ts`):** PKT/UTC conversion, past-slot expiry, Zod validation, query clamping, and allowed/disallowed status transitions.
  - **Real-Database Integration & API Tests (`tests/api-rbac-and-booking.test.ts`, `tests/booking-concurrency.test.ts`, `tests/status-and-audit.test.ts`):** Isolated via `DATABASE_URL_TEST` (`tests/test-db.ts`), covering RBAC (`401`/`403`/`200`), 10-request concurrency lock (`409 Conflict`), mid-flight `IN_PROGRESS` reassignment block, and atomic `ActivityLog` writes.
  - **End-to-End Tests (`e2e/booking-and-office.spec.ts`):** Playwright customer booking flow and office worker assignment + audit log flow.

---

## Automated Test Suite & GitHub Actions CI

- **GitHub Actions CI Pipeline (`.github/workflows/ci.yml`):** Runs on every push and pull request to `main` with a PostgreSQL 16 service container, applying `prisma/sql/partial_unique_index.sql`, typecheck (`tsc --noEmit`), lint, Vitest unit & real-database integration tests (`--no-file-parallelism`), Playwright E2E tests, and `npm run build`.
- **Passing CI Run (Green Checkmark):** https://github.com **Deliberate-Break Pull Request (Red -> Green Demo):** https://github.com