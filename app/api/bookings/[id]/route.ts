import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/permissions";
import {
  BookingConflictError,
  cancelCustomerBooking,
  rescheduleCustomerBooking,
} from "@/lib/booking-service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireRole([Role.CUSTOMER]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const bookingId = Number(id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ error: "Invalid booking ID." }, { status: 400 });
  }

  try {
    const body = await req.json();
    if (body.action === "CANCEL") {
      const updated = await cancelCustomerBooking(bookingId, auth.user.userId);
      return NextResponse.json({ booking: updated });
    }

    if (body.action === "RESCHEDULE") {
      const updated = await rescheduleCustomerBooking(
        bookingId,
        auth.user.userId,
        body,
      );
      return NextResponse.json({ booking: updated });
    }

    return NextResponse.json(
      { error: "Action must be CANCEL or RESCHEDULE." },
      { status: 400 },
    );
  } catch (err) {
    if (err instanceof BookingConflictError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unexpected error updating booking." },
      { status: 500 },
    );
  }
}
