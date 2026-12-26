import { sameOriginOk, crossSite } from '@/lib/origin';
import { prisma } from '@/lib/db';
import { superAdminApi } from '@/lib/api-guard';
import { fmtDateTime } from '@/lib/format';
import { csvResponse } from '@/lib/csv';
import { WALLET_KINDS, periodFromQuery } from '@/lib/wallet-report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  // مصدر الطلب لازم يكون الموقع نفسه (حماية CSRF لمسارات الـAPI)
  if (!sameOriginOk(request)) return crossSite();
  const guard = await superAdminApi();
  if (guard.response) return guard.response;

  const url = new URL(request.url);
  const period = periodFromQuery(Object.fromEntries(url.searchParams.entries()));

  const entries = await prisma.walletEntry.findMany({
    where: { createdAt: { gte: period.start, lt: period.end } },
    orderBy: { createdAt: 'asc' },
    take: 50000,
    include: { user: { select: { name: true, phone: true } } },
  });

  const rows = entries.map((entry) => [
    fmtDateTime(entry.createdAt),
    entry.user.name,
    entry.user.phone,
    WALLET_KINDS[entry.kind] || entry.kind,
    entry.amount,
    entry.reason || '',
    entry.refType || '',
    entry.refId || '',
  ]);

  const net = entries.reduce((sum, entry) => sum + entry.amount, 0);
  rows.push([], ['الصافي', '', '', '', net, '', '', '']);

  return csvResponse(
    `wallet-${period.from}-to-${period.to}.csv`,
    ['التاريخ', 'الطالب', 'الموبايل', 'النوع', 'المبلغ', 'السبب', 'نوع المرجع', 'المرجع'],
    rows,
  );
}
