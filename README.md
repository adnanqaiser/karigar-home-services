# Karigar Home Services

A full-stack home services booking, dispatch, and audit platform built for Pakistan (Asia/Karachi PKT timezone) using **Next.js (App Router)**, **TypeScript**, **PostgreSQL (Neon)**, **Prisma ORM**, **Vitest**, **Playwright**, and **GitHub Actions CI**.

---

## Live Production Deployment & Demo Accounts

- **Live Application URL:** https://karigar-home-services.vercel.app
- **Health Check Endpoint:** https://karigar-home-services.vercel.app/api/health

| Role | Email | Password | Portal Route |
| :--- | :--- | :--- | :--- |
| **Customer** | `customer@karigar.pk` | `Karigar@123` | `/customer` |
| **Worker** | `worker@karigar.pk` | `Karigar@123` | `/worker` |
| **Office Admin** | `office@karigar.pk` | `Karigar@123` | `/office` |

---

## Local Setup & Running Tests

1. Clone the repository and install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DATABASE_URL_TEST` (a separate test PostgreSQL database), and `JWT_SECRET`.
3. Push schema and seed demo data: `npx prisma db push && npx prisma db execute --file prisma/sql/partial_unique_index.sql --schema prisma/schema.prisma && npx prisma db seed`
4. Run automated tests: `npx vitest run --no-file-parallelism` and `npx playwright test`

---

## System Architecture

```mermaid
flowchart TD
  Client[Browser: Customer / Worker / Office UI] -->|HTTPS + Security Headers| NextApp[Next.js App Router on Vercel]
  NextApp -->|JWT Cookie Auth + Postgres Rate Limiter| API[API Routes & Server Components]
  API -->|Prisma ORM Transactions| Neon[(Neon PostgreSQL Production DB)]
  API -->|GET /api/health| Health[DB Ping & Latency Probe]
  NextApp -->|instrumentation.ts + error.tsx| Logs[Structured JSON Error Logs]
  GitHub[GitHub Push / PR] -->|CI Trigger| GHA[GitHub Actions: Typecheck, Lint, Vitest, Playwright E2E, Build]
```

---

## Database Schema Summary

- **`User`**: Stores `id`, `name`, `email`, `password` (bcrypt hash), `role` (`CUSTOMER`, `WORKER`, `OFFICE`), and `phone`.
- **`WorkerProfile`**: Links a `WORKER` user to `hourlyRate`, `rating`, `isActive`, and many-to-many `WorkerService` & `WorkerArea` coverage tables.
- **`Service` & `Area`**: Home service catalog (with `basePrice` in PKR) and Rawalpindi/Islamabad coverage zones.
- **`Booking`**: Stores `customerId`, `workerId`, `serviceId`, `areaId`, `scheduledDate` (PKT), `timeSlot`, `startTimeUtc`, `endTimeUtc`, `status` (`PENDING`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`), and `totalAmount`, protected by a PostgreSQL partial unique index (`Booking_active_worker_start_idx`) on `(workerId, startTimeUtc) WHERE status != 'CANCELLED'`.
- **`ActivityLog`**: Immutable audit trail recording `bookingId`, `actorId`, `actorRole`, `action`, `oldValue`, and `newValue` inside the same transaction as every status or worker change.
- **`LoginAttempt`**: Persists failed login counts and sliding 15-minute windows in PostgreSQL for cross-instance rate limiting (`429 Too Many Requests`).

---

## Key Technical Decisions

1. **Database-Enforced Double-Booking Lock**: A PostgreSQL partial unique index (`Booking_active_worker_start_idx`) guarantees two concurrent bookings or reassignments for the same worker and active slot can never both succeed, mapping Prisma `P2002` errors to HTTP `409 Conflict`.
2. **UTC Storage with Explicit PKT Conversion**: All slots are converted from `Asia/Karachi` (UTC+5) to UTC timestamps (`lib/time.ts`) before persistence and formatted back to PKT on display.
3. **Atomic State Machine & Audit Trail**: `lib/status-machine.ts` validates allowed status transitions and blocks mid-flight `IN_PROGRESS` reassignments, writing the `Booking` update and `ActivityLog` entry inside a single `prisma.$transaction`.
4. **Defense-in-Depth Security & Observability**: HTTP security headers in `next.config.ts`, PostgreSQL-backed rate limiting on `POST /api/auth/login`, `GET /api/health` database connectivity probe, `app/error.tsx` + `app/global-error.tsx` friendly boundaries, and root `instrumentation.ts` (`onRequestError`) structured JSON error logging.

---



---

## Security, Rate Limiting & Observability Implementation

- **HTTP Security Headers (`next.config.ts`):** Sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` across all routes.
- **Sign-In Rate Limiting (`lib/rate-limit.ts` & `app/api/auth/login/route.ts`):** Tracks failed login attempts per IP and email in PostgreSQL (`LoginAttempt` model in `prisma/schema.prisma`), blocking repeated attempts with HTTP `429 Too Many Requests` (`Retry-After` header) after 5 failures within 15 minutes.
- **Health Check Endpoint (`app/api/health/route.ts`):** Executes a live `SELECT 1` database query and returns `200 OK` (`database: "connected"`) or `503 Service Unavailable` (`database: "disconnected"`) with latency metrics.
- **Error Boundaries & Structured Server Logging (`app/error.tsx`, `app/global-error.tsx`, `instrumentation.ts`):** Displays a friendly fallback UI to users on unexpected errors while emitting structured JSON logs via Next.js `onRequestError` in root `instrumentation.ts`.

## Known Limits

- **Rate Limiter Residual Limit**: Sign-in rate limiting is tracked per-IP and per-email in PostgreSQL (`LoginAttempt`), so it survives cold starts, but it is not a distributed lock.
- **Fixed 2-Hour Slot Windows**: Availability is modeled around four predefined PKT time slots (`09:00 AM`, `11:30 AM`, `02:30 PM`, `05:00 PM`) rather than arbitrary minute-level scheduling.
- **No Online Payment Gateway**: Bookings record `totalAmount` in PKR for cash-on-completion settlement; Stripe/JazzCash checkout is out of scope.
- **Polling vs. Real-Time WebSockets**: Office and worker dashboards refresh state on navigation/mutations rather than pushing live WebSocket notifications.

---

## Automated Test Suite & GitHub Actions CI

- **GitHub Actions Workflow File:** `.github/workflows/ci.yml` (runs on every `push` and `pull_request` to `main` with a PostgreSQL 16 service container, applying `prisma/sql/partial_unique_index.sql`, `tsc --noEmit`, `npm run lint`, Vitest unit & real-DB tests, Playwright E2E tests, and `npm run build`).
- **Passing GitHub Actions Run (Green Checkmark):** https://github.com/adnanqaiser/karigar-home-services/actions/runs/53100556565
