import { PrismaClient, Role, BookingStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SERVICES_DATA = [
  { name: 'AC Repair & Gas Refill', category: 'HVAC', basePrice: 2500, description: 'Split and inverter AC servicing, gas charging, and cooling repair.' },
  { name: 'Electrical Wiring & UPS Setup', category: 'Electrical', basePrice: 1800, description: 'Circuit breaker replacement, UPS/inverter installation, and fault fixing.' },
  { name: 'Plumbing & Leak Repair', category: 'Plumbing', basePrice: 1500, description: 'Pipe leakage, tap replacement, water tank valve, and geyser fitting.' },
  { name: 'Deep Home & Sofa Cleaning', category: 'Cleaning', basePrice: 4500, description: 'Full apartment deep sanitization, carpet, and sofa shampooing.' },
  { name: 'Carpentry & Door Lock Repair', category: 'Carpentry', basePrice: 2000, description: 'Furniture assembly, cabinet hinges, and smart/deadbolt lock installation.' },
  { name: 'Interior Wall Painting', category: 'Painting', basePrice: 6000, description: 'Emulsion and weather-shield wall painting with surface preparation.' },
  { name: 'Washing Machine & Fridge Repair', category: 'Appliances', basePrice: 2200, description: 'Compressor diagnostics, PCB repair, and drum maintenance.' },
  { name: 'CCTV & Smart Security Setup', category: 'Security', basePrice: 5500, description: 'IP camera mounting, DVR configuration, and mobile viewing setup.' },
  { name: 'Solar Panel Cleaning & Inspection', category: 'Energy', basePrice: 3000, description: 'De-ionized solar plate washing and inverter health check.' },
  { name: 'Pest Control & Termite Treatment', category: 'Maintenance', basePrice: 4000, description: 'Odorless kitchen cockroach, bedbug, and termite spray.' },
];

const AREAS_DATA = [
  { name: 'Bahria Town Phase 1-8', city: 'Rawalpindi' },
  { name: 'DHA Phase 1-5', city: 'Islamabad' },
  { name: 'F-6 / F-7 / F-8 Sectors', city: 'Islamabad' },
  { name: 'G-9 / G-10 / G-11 Sectors', city: 'Islamabad' },
  { name: 'Satellite Town & Commercial Market', city: 'Rawalpindi' },
  { name: 'Chaklala Scheme III', city: 'Rawalpindi' },
];

const TIME_SLOTS = ['09:00 AM', '11:30 AM', '02:30 PM', '05:00 PM'];
const STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.IN_PROGRESS,
  BookingStatus.COMPLETED,
  BookingStatus.CANCELLED,
];

function pktSlotToUtcRange(dayOffset: number, timeSlot: string) {
  const slotHourMap: Record<string, number> = {
    '09:00 AM': 9,
    '11:30 AM': 11,
    '02:30 PM': 14,
    '05:00 PM': 17,
  };
  const slotMinMap: Record<string, number> = {
    '09:00 AM': 0,
    '11:30 AM': 30,
    '02:30 PM': 30,
    '05:00 PM': 0,
  };
  const pktHour = slotHourMap[timeSlot] ?? 9;
  const pktMin = slotMinMap[timeSlot] ?? 0;
  // Convert PKT (UTC+5) to UTC
  const startTimeUtc = new Date(Date.UTC(2027, 0, dayOffset, pktHour - 5, pktMin, 0));
  const endTimeUtc = new Date(startTimeUtc.getTime() + 2 * 60 * 60 * 1000);
  return { startTimeUtc, endTimeUtc };
}

async function main() {
  console.log('Cleaning existing data...');
  await prisma.booking.deleteMany();
  await prisma.workerService.deleteMany();
  await prisma.workerArea.deleteMany();
  await prisma.workerProfile.deleteMany();
  await prisma.service.deleteMany();
  await prisma.area.deleteMany();
  await prisma.user.deleteMany();

  const hashedPassword = await bcrypt.hash('Karigar@123', 10);

  // 1. Create Office Staff User
  await prisma.user.create({
    data: {
      name: 'Ayesha Office Admin',
      email: 'office@karigar.pk',
      password: hashedPassword,
      role: Role.OFFICE,
      phone: '+92-300-1110001',
    },
  });

  // 2. Create 10 Customers
  const customers = [];
  for (let i = 1; i <= 10; i++) {
    const customer = await prisma.user.create({
      data: {
        name: i === 1 ? 'Adnan Customer' : `Customer User ${i}`,
        email: i === 1 ? 'customer@karigar.pk' : `customer${i}@karigar.pk`,
        password: hashedPassword,
        role: Role.CUSTOMER,
        phone: `+92-301-22200${String(i).padStart(2, '0')}`,
      },
    });
    customers.push(customer);
  }

  // 3. Create 10 Services
  const services = [];
  for (const s of SERVICES_DATA) {
    const created = await prisma.service.create({ data: s });
    services.push(created);
  }

  // 4. Create 6 Areas
  const areas = [];
  for (const a of AREAS_DATA) {
    const created = await prisma.area.create({ data: a });
    areas.push(created);
  }

  // 5. Create 20 Workers with WorkerProfile, Services & Areas
  const workers = [];
  for (let i = 1; i <= 20; i++) {
    const user = await prisma.user.create({
      data: {
        name: i === 1 ? 'Bilal Karigar' : `Karigar Technician ${i}`,
        email: i === 1 ? 'worker@karigar.pk' : `worker${i}@karigar.pk`,
        password: hashedPassword,
        role: Role.WORKER,
        phone: `+92-302-33300${String(i).padStart(2, '0')}`,
      },
    });

    const profile = await prisma.workerProfile.create({
      data: {
        userId: user.id,
        bio: `Certified home service specialist #${i} with 5+ years of verified field experience.`,
        hourlyRate: 1500 + (i % 5) * 300,
        rating: Number((4.5 + (i % 5) * 0.1).toFixed(1)),
        isActive: true,
      },
    });

    const s1 = services[(i - 1) % services.length];
    const s2 = services[i % services.length];
    await prisma.workerService.createMany({
      data: [
        { workerId: profile.id, serviceId: s1.id },
        { workerId: profile.id, serviceId: s2.id },
      ],
    });

    const a1 = areas[(i - 1) % areas.length];
    const a2 = areas[i % areas.length];
    await prisma.workerArea.createMany({
      data: [
        { workerId: profile.id, areaId: a1.id },
        { workerId: profile.id, areaId: a2.id },
      ],
    });

    workers.push(profile);
  }

  // 6. Create 100 Non-Overlapping Bookings with UTC timestamps
  const usedTuples = new Set<string>();
  const bookingsToCreate = [];

  for (let idx = 0; idx < 100; idx++) {
    const worker = workers[idx % workers.length];
    const dayOffset = Math.floor(idx / 20) + 1;
    const slotIndex = (Math.floor(idx / 20) + (idx % 4)) % TIME_SLOTS.length;

    const scheduledDate = `2027-01-${String(dayOffset).padStart(2, '0')}`;
    const timeSlot = TIME_SLOTS[slotIndex];
    const tupleKey = `${worker.id}|${scheduledDate}|${timeSlot}`;

    if (usedTuples.has(tupleKey)) {
      throw new Error(`Duplicate slot detected in seed: ${tupleKey}`);
    }
    usedTuples.add(tupleKey);

    const { startTimeUtc, endTimeUtc } = pktSlotToUtcRange(dayOffset, timeSlot);
    const customer = customers[idx % customers.length];
    const service = services[idx % services.length];
    const area = areas[idx % areas.length];
    const status = STATUSES[idx % STATUSES.length];

    bookingsToCreate.push({
      customerId: customer.id,
      workerId: worker.id,
      serviceId: service.id,
      areaId: area.id,
      scheduledDate,
      timeSlot,
      startTimeUtc,
      endTimeUtc,
      address: `House #${10 + idx}, Street ${(idx % 15) + 1}, ${area.name}`,
      notes: `Standard ${service.name} booking request #${idx + 1}.`,
      status,
      totalAmount: service.basePrice,
    });
  }

  await prisma.booking.createMany({ data: bookingsToCreate });

  console.log('Seed completed successfully with UTC timestamps and 100 non-overlapping bookings.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
