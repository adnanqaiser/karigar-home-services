CREATE UNIQUE INDEX IF NOT EXISTS "Booking_active_worker_start_idx"
ON "Booking"("workerId", "startTimeUtc")
WHERE "status" != 'CANCELLED';
