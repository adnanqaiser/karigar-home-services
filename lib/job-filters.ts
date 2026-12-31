import { BookingStatus, Prisma } from '@prisma/client';

const SORT_ALLOWLIST: Record<string, Prisma.BookingOrderByWithRelationInput> = {
  date_desc: { startTimeUtc: 'desc' },
  date_asc: { startTimeUtc: 'asc' },
  amount_desc: { totalAmount: 'desc' },
};

export function buildJobQueryFromParams(
  raw: Record<string, string | string[] | undefined>
) {
  const getStr = (k: string) => (typeof raw[k] === 'string' ? raw[k].trim() : '');

  const q = getStr('q');
  const status = getStr('status');
  const areaId = Number(getStr('areaId') || 0);
  const serviceId = Number(getStr('serviceId') || 0);
  const date = getStr('date');
  const rawSort = getStr('sort');
  const sort = rawSort in SORT_ALLOWLIST ? rawSort : 'date_desc';

  const parsedPage = Number(getStr('page'));
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const parsedSize = Number(getStr('pageSize'));
  const pageSize =
    Number.isFinite(parsedSize) && parsedSize >= 1
      ? Math.min(50, Math.floor(parsedSize))
      : 10;

  const where: Prisma.BookingWhereInput = {};
  if (status && Object.values(BookingStatus).includes(status as BookingStatus)) {
    where.status = status as BookingStatus;
  }
  if (Number.isFinite(areaId) && areaId > 0) where.areaId = areaId;
  if (Number.isFinite(serviceId) && serviceId > 0) where.serviceId = serviceId;
  if (date) where.scheduledDate = date;
  if (q) {
    where.OR = [
      { address: { contains: q, mode: 'insensitive' } },
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { worker: { user: { name: { contains: q, mode: 'insensitive' } } } },
      { service: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  return {
    where,
    orderBy: SORT_ALLOWLIST[sort],
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}
