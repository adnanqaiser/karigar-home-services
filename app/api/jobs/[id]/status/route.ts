import { NextResponse } from 'next/server';
import { z } from 'zod';
import { BookingStatus, Role } from '@prisma/client';
import { requireRole } from '@/lib/permissions';
import {
  JobTransitionError,
  reassignBookingWorker,
  transitionBookingStatus,
} from '@/lib/status-machine';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('STATUS'),
    status: z.nativeEnum(BookingStatus),
  }),
  z.object({
    action: z.literal('REASSIGN'),
    workerId: z.number().int().positive('Please select a valid worker.'),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole([Role.WORKER, Role.OFFICE]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const bookingId = Number(id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ error: 'Invalid booking ID.' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request payload.' },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'STATUS') {
      const result = await transitionBookingStatus({
        bookingId,
        nextStatus: parsed.data.status,
        actorId: auth.user.userId,
        actorRole: auth.user.role,
      });
      return NextResponse.json(result);
    }

    const result = await reassignBookingWorker({
      bookingId,
      newWorkerId: parsed.data.workerId,
      actorId: auth.user.userId,
      actorRole: auth.user.role,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof JobTransitionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: 'Unexpected error updating job.' },
      { status: 500 }
    );
  }
}
