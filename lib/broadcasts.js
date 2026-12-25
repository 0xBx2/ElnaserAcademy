import { prisma } from './db';
import { notifyUsers } from './notify';
import { enqueue } from './senders';

/**
 * البث: الأدمن بيكتب رسالة ويختار مين يستقبلها، والمنصة بتحسب العدد،
 * بتعمل إشعار جوه المنصة لكل مستلم، وبتحط رسالة في طابور الواتساب.
 * الإشعار الجوهري دايمًا بيتبعت، فالرسالة مش بتضيع لو مفيش بوت مربوط.
 */

export const TARGETS = [
  { value: 'all', label: 'كل الطلاب المسجلين' },
  { value: 'subscribers', label: 'المشتركين بس' },
  { value: 'stage', label: 'مرحلة معينة (عام/أزهر)' },
  { value: 'grade', label: 'سنة دراسية معينة' },
  { value: 'subject', label: 'مادة معينة' },
];

/** قائمة المستلمين حسب الاستهداف. */
export async function resolveAudience({ target = 'all', targetValue = null }) {
  if (target === 'subscribers') {
    const rows = await prisma.subjectSubscription.findMany({
      where: { status: 'approved' },
      select: { userId: true },
      distinct: ['userId'],
    });
    const ids = rows.map((r) => r.userId);
    return prisma.user.findMany({ where: { id: { in: ids }, role: 'student' }, select: { id: true, name: true, phone: true } });
  }

  if (target === 'stage' || target === 'grade') {
    return prisma.user.findMany({
      where: { role: 'student', ...(target === 'stage' ? { stage: String(targetValue || '') } : { grade: String(targetValue || '') }) },
      select: { id: true, name: true, phone: true },
    });
  }

  if (target === 'subject') {
    const subs = await prisma.subjectSubscription.findMany({
      where: { status: 'approved', subjectId: String(targetValue || '') },
      select: { userId: true },
      distinct: ['userId'],
    });
    const ids = subs.map((r) => r.userId);
    return prisma.user.findMany({ where: { id: { in: ids }, role: 'student' }, select: { id: true, name: true, phone: true } });
  }

  return prisma.user.findMany({ where: { role: 'student' }, select: { id: true, name: true, phone: true } });
}

/** كام واحد هيستقبل؟ (للعدّاد قبل الإرسال) */
export async function audienceCount(opts) {
  const rows = await resolveAudience(opts);
  return rows.length;
}

/**
 * إنشاء بث: إشعار جوه المنصة للكل + طابور واتساب.
 * scheduledAt بيأجّل الطابور لو حبيت.
 */
export async function createBroadcast({ title, body, target = 'all', targetValue = null, adminId = null, scheduledAt = null }) {
  if (!String(title || '').trim() || !String(body || '').trim()) throw new Error('العنوان والنص مطلوبين');
  const audience = await resolveAudience({ target, targetValue });

  const broadcast = await prisma.broadcast.create({
    data: {
      title: String(title).trim(),
      body: String(body).trim(),
      target,
      targetValue: targetValue ? String(targetValue) : null,
      recipients: audience.length,
      status: 'queued',
      createdBy: adminId,
    },
  });

  if (audience.length) {
    // الإشعار الجوهري: الرسالة تفضل موجودة في المنصة مهما حصل في الواتساب
    await notifyUsers(audience.map((u) => u.id), { type: 'announcement', title, body, whatsapp: false });

    for (const user of audience) {
      if (!user.phone) continue;
      await enqueue({ toPhone: user.phone, body, kind: 'broadcast', userId: user.id, broadcastId: broadcast.id, scheduledAt });
    }
  }

  return { id: broadcast.id, recipients: audience.length };
}

/** البثوث السابقة وحالة كل واحد. */
export async function listBroadcasts() {
  const rows = await prisma.broadcast.findMany({ orderBy: { createdAt: 'desc' }, take: 30 });
  const stats = await prisma.outboundMessage.groupBy({
    by: ['broadcastId', 'status'],
    where: { broadcastId: { in: rows.map((r) => r.id) } },
    _count: { _all: true },
  });
  const map = new Map();
  for (const row of stats) {
    const entry = map.get(row.broadcastId) || { sent: 0, queued: 0, failed: 0 };
    if (row.status === 'sent') entry.sent = row._count._all;
    if (row.status === 'queued') entry.queued = row._count._all;
    if (row.status === 'failed') entry.failed = row._count._all;
    map.set(row.broadcastId, entry);
  }
  return rows.map((row) => ({ ...row, stats: map.get(row.id) || { sent: 0, queued: 0, failed: 0 } }));
}

/** التذكيرات التلقائية الموجودة (للعرض جانب البث اليدوي). */
export const AUTOMATIC = [
  { key: 'activated', label: 'تفعيل الاشتراك', note: 'بيتبعت لما الأدمن يوافق على الاشتراك' },
  { key: 'expiring', label: 'فاضل ٣ أيام على انتهاء الاشتراك', note: 'بيتفحص كل مرة الطالب يفتح حسابه' },
  { key: 'newLesson', label: 'درس جديد نزل', note: 'بيتبعت لطلاب الدرس لما ينشر' },
];
