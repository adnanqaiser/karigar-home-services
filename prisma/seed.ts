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

  // 2. Create 10 Customers (including primary demo customer)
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

    // Assign 2 distinct services and 2 distinct areas per worker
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

  // 6. Create 100 Non-Overlapping Bookings
  // Deterministic mapping guarantees every (workerId, scheduledDate, timeSlot) tuple is 100% unique
  const usedTuples = new Set<string>();
  const bookingsToCreate = [];

  for (let idx = 0; idx < 100; idx++) {
    const worker = workers[idx % workers.length]; // 5 bookings per worker across 20 workers
    const dayOffset = Math.floor(idx / 20) + 1; // Days 1..5 in Jan 2027
    const slotIndex = (Math.floor(idx / 20) + (idx % 4)) % TIME_SLOTS.length;

    const scheduledDate = `2027-01-${String(dayOffset).padStart(2, '0')}`;
    const timeSlot = TIME_SLOTS[slotIndex];
    const tupleKey = `${worker.id}|${scheduledDate}|${timeSlot}`;

    if (usedTuples.has(tupleKey)) {
      throw new Error(`Duplicate slot detected in seed: ${tupleKey}`);
    }
    usedTuples.add(tupleKey);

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
      address: `House #${10 + idx}, Street ${(idx % 15) + 1}, ${area.name}`,
      notes: `Standard ${service.name} booking request #${idx + 1}.`,
      status,
      totalAmount: service.basePrice,
    });
  }

  await prisma.booking.createMany({ data: bookingsToCreate });

  console.log('Seed completed successfully:');
  console.log(`- 1 Office Admin (office@karigar.pk / Karigar@123)`);
  console.log(`- 10 Customers (customer@karigar.pk / Karigar@123)`);
  console.log(`- 20 Workers (worker@karigar.pk / Karigar@123)`);
  console.log(`- 10 Services, 6 Areas, and 100 Non-Overlapping Bookings`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
