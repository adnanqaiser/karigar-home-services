import { test, expect } from '@playwright/test';
import { BookingStatus } from '@prisma/client';
import { resetTestDatabase, testPrisma } from '../tests/test-db';
import { pktSlotToUtc } from '../lib/time';

test.describe('Karigar Home Services E2E Journeys', () => {
  let seedData: Awaited<ReturnType<typeof resetTestDatabase>>;

  test.beforeEach(async () => {
    seedData = await resetTestDatabase();
  });

  test.afterAll(async () => {
    await testPrisma.$disconnect();
  });

  test('Journey 1: Customer logs in, selects service/area/date/slot, and books a technician', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.fill('input[type="email"]', 'customer@karigar.pk');
    await page.fill('input[type="password"]', 'Karigar@123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/customer/);
    await expect(page.getByText('Book a Verified Karigar')).toBeVisible();

    // Select future date and wait for free slots
    await page.fill('input[type="date"]', '2027-08-10');
    await expect(page.getByText('09:00 AM PKT')).toBeVisible();

    // Confirm booking
    await page.click('button:has-text("Confirm Booking")');
    await expect(page.getByText(/Booking confirmed for 2027-08-10/i)).toBeVisible();
    await expect(page.getByText('My Bookings (1)')).toBeVisible();
  });

  test('Journey 2: Office admin logs in, reassigns a job to another worker, and confirms status with audit log', async ({
    page,
  }) => {
    const { startTimeUtc, endTimeUtc } = pktSlotToUtc('2027-08-12', '11:30 AM');
    await testPrisma.booking.create({
      data: {
        customerId: seedData.customers[0].id,
        workerId: seedData.workers[0].profile.id,
        serviceId: seedData.service.id,
        areaId: seedData.area.id,
        scheduledDate: '2027-08-12',
        timeSlot: '11:30 AM',
        startTimeUtc,
        endTimeUtc,
        address: 'House #99, E2E Office Test Street',
        status: BookingStatus.PENDING,
        totalAmount: 2500,
      },
    });

    await page.goto('/login');
    await page.fill('input[type="email"]', 'office@karigar.pk');
    await page.fill('input[type="password"]', 'Karigar@123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/office/);
    await expect(page.getByText('Filtered Jobs (1 total)')).toBeVisible();

    // Reassign worker to second worker (Usman Karigar)
    const workerSelect = page.locator('select').filter({ hasText: 'Worker: Bilal Karigar' });
    await workerSelect.selectOption(String(seedData.workers[1].profile.id));
    await expect(page.getByText('Booking #1 updated and logged.')).toBeVisible();

    // Confirm booking status
    await page.click('button:has-text("Confirm")');
    await expect(page.getByText('Activity Audit Log')).toBeVisible();
    await expect(page.getByText(/WORKER_REASSIGNED/)).toBeVisible();
  });
});
