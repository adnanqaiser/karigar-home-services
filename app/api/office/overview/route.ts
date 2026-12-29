import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/permissions";

export async function GET() {
  const auth = await requireRole([Role.OFFICE]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [
    workersCount,
    servicesCount,
    areasCount,
    bookingsCount,
    recentBookings,
  ] = await Promise.all([
    prisma.workerProfile.count(),
    prisma.service.count(),
    prisma.area.count(),
    prisma.booking.count(),
    prisma.booking.findMany({
      take: 15,
      include: {
        service: true,
        area: true,
        customer: { select: { name: true } },
        worker: { include: { user: { select: { name: true } } } },
      },
      orderBy: { id: "desc" },
    }),
  ]);

  return NextResponse.json({
    role: auth.user.role,
    stats: { workersCount, servicesCount, areasCount, bookingsCount },
    recentBookings,
  });
}
