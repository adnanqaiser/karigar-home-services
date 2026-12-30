# Karigar Home Services — Booking & Job Management Platform

A full-stack home services booking and job management platform built with **Next.js (App Router)**, **TypeScript**, **Prisma ORM**, **PostgreSQL**, and **Tailwind CSS**, featuring strict server-side Role-Based Access Control (RBAC) and database-level double-booking protection.

---

## Exact Project File Paths (Review Reference)

- **Database Schema:** `prisma/schema.prisma`
- **Deterministic Seed Script:** `prisma/seed.ts`
- **Centralized RBAC Permission Helper:** `lib/permissions.ts`
- **JWT Session Utilities:** `lib/jwt.ts`
- **Prisma Singleton Client:** `lib/prisma.ts`
- **Authentication APIs:**
  - `app/api/auth/login/route.ts`
  - `app/api/auth/logout/route.ts`
- **Role-Protected API Routes (return `401` / `403` on unauthorized access):**
  - `app/api/customer/bookings/route.ts` (`CUSTOMER` only)
  - `app/api/worker/jobs/route.ts` (`WORKER` only)
  - `app/api/office/overview/route.ts` (`OFFICE` only)
- **Frontend Role Dashboards & Sign-In:**
  - `app/login/page.tsx`
  - `app/customer/page.tsx` (`CUSTOMER` dashboard)
  - `app/worker/page.tsx` (`WORKER` dashboard)
  - `app/office/page.tsx` (`OFFICE` dashboard)

---

## Role-Based Access Control (RBAC) Matrix

All authorization checks run server-side inside `requireRole(allowedRoles)` (`lib/permissions.ts`) by verifying the HTTP-only `karigar_session` JWT cookie.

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

## Three Key Architectural Design Choices

1. **Composite Unique Constraint for Double-Booking Prevention (`@@unique([workerId, scheduledDate, timeSlot])`)**
   - Enforced directly at the PostgreSQL database level on the `Booking` model so two concurrent requests can never assign the same worker to the same date and time slot.
   - *Trade-off / Scope Note:* Using discrete fixed slot strings (`09:00 AM`, `11:30 AM`, `02:30 PM`, `05:00 PM`) prevents exact slot collisions cleanly, while variable-duration multi-slot interval overlap checks are planned for the next booking-engine task.

2. **Centralized Discriminated-Union Permission Helper (`requireRole` in `lib/permissions.ts`)**
   - Instead of duplicating cookie parsing or role checks across routes, `requireRole(allowedRoles: Role[])` verifies the HTTP-only JWT cookie once and returns `{ authorized: true, user }` or `{ authorized: false, status: 401 | 403, error }`.
   - Returning a pure result object rather than throwing lets API handlers respond with proper `401`/`403` JSON status codes while Server Component pages cleanly trigger `redirect()`.

3. **Normalized Junction Tables (`WorkerService` & `WorkerArea`) with Strategic Indexes**
   - Workers can offer multiple services across multiple service areas without duplicating profile records, enforced via `@@unique([workerId, serviceId])` and `@@unique([workerId, areaId])`.
   - Foreign keys (`customerId`, `workerId`, `status`, `scheduledDate`) are indexed to keep role-filtered dashboard queries fast as booking volume grows.

---

## Local Setup & Seed Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables in `.env`:**
   ```env
   DATABASE_URL="postgresql://..."
   JWT_SECRET="your-secret-key"
   ```
3. **Push Prisma schema & seed sample data (20 workers, 10 services, 6 areas, 100 bookings):**
   ```bash
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. **Run development server:**
   ```bash
   npm run dev
   ```

### Demo Credentials (Password for all: `Karigar@123`)
- **Customer:** `customer@karigar.pk`
- **Worker:** `worker@karigar.pk`
- **Office Admin:** `office@karigar.pk`
