import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";

const testUrlRaw = process.env.DATABASE_URL_TEST;
const devUrlRaw = process.env.DATABASE_URL;

if (!testUrlRaw) {
  throw new Error(
    "FATAL: DATABASE_URL_TEST is missing! Refusing to run integration tests against dev database.",
  );
}

if (devUrlRaw && process.env.CI !== 'true') {
  const parsedDev = new URL(devUrlRaw);
  const parsedTest = new URL(testUrlRaw);
  if (
    parsedDev.host === parsedTest.host &&
    parsedDev.pathname === parsedTest.pathname
  ) {
    throw new Error(
      `FATAL: DATABASE_URL_TEST points to the same host and database (${parsedTest.host}${parsedTest.pathname}) as DATABASE_URL!`
    );
  }
}

// Point Prisma strictly to the isolated test database
process.env.DATABASE_URL = testUrlRaw;

export const testPrisma = new PrismaClient({
  datasources: { db: { url: testUrlRaw } },
});

export async function resetTestDatabase() {
  await testPrisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "ActivityLog",
      "Booking",
      "WorkerService",
      "WorkerArea",
      "WorkerProfile",
      "Service",
      "Area",
      "User"
    RESTART IDENTITY CASCADE;
  `);

  await testPrisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "Booking_active_worker_start_idx"
    ON "Booking"("workerId", "startTimeUtc")
    WHERE "status" != 'CANCELLED';
  `);

  const password = await bcrypt.hash("Karigar@123", 10);

  const office = await testPrisma.user.create({
    data: {
      name: "Office Admin Test",
      email: "office@karigar.pk",
      password,
      role: Role.OFFICE,
      phone: "+92-300-1110001",
    },
  });

  const customers = [];
  for (let i = 1; i <= 10; i++) {
    const c = await testPrisma.user.create({
      data: {
        name: i === 1 ? "Adnan Customer" : `Customer ${i}`,
        email: i === 1 ? "customer@karigar.pk" : `customer${i}@karigar.pk`,
        password,
        role: Role.CUSTOMER,
        phone: `+92-301-22200${String(i).padStart(2, "0")}`,
      },
    });
    customers.push(c);
  }

  const service = await testPrisma.service.create({
    data: {
      name: "AC Repair & Gas Refill",
      category: "HVAC",
      basePrice: 2500,
    },
  });

  const area = await testPrisma.area.create({
    data: {
      name: "Bahria Town Phase 1-8",
      city: "Rawalpindi",
    },
  });

  const workers = [];
  for (let i = 1; i <= 2; i++) {
    const wUser = await testPrisma.user.create({
      data: {
        name: i === 1 ? "Bilal Karigar" : "Usman Karigar",
        email: i === 1 ? "worker@karigar.pk" : `worker${i}@karigar.pk`,
        password,
        role: Role.WORKER,
        phone: `+92-302-333000${i}`,
      },
    });
    const wProfile = await testPrisma.workerProfile.create({
      data: {
        userId: wUser.id,
        hourlyRate: 1800,
        rating: 4.9,
        isActive: true,
      },
    });
    await testPrisma.workerService.create({
      data: { workerId: wProfile.id, serviceId: service.id },
    });
    await testPrisma.workerArea.create({
      data: { workerId: wProfile.id, areaId: area.id },
    });
    workers.push({ user: wUser, profile: wProfile });
  }

  return { office, customers, service, area, workers };
}
