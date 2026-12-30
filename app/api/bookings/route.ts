import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { requireRole } from '@/lib/permissions';
import {
  BookingConflictError,
  createProtectedBooking,
} from '@/lib/booking-service';

export async function POST(req: Request) {
  const auth = await requireRole([Role.CUSTOMER]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const booking = await createProtectedBooking(auth.user.userId, body);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    if (err instanceof BookingConflictError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: 'Unexpected error creating booking.' },
      { status: 500 }
    );
  }
}
