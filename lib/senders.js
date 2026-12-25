import { prisma } from './db';

/**
 * مجموعة بوتات الواتساب: التوزيع على البوتات، الحد اليومي لكل بوت،
 * وطابور إرسال بيعيد المحاولة على بوت تاني.
 * الإرسال نفسه بيتوصّل من بره (بوت حيدرة): لو مفيش بوت مربوط أو مفيش
 * رابط إرسال، الرسالة بتفضل في الطابور والمنصة شغالة عادي.
 */

const DEFAULT_DAILY_CAP = Number(process.env.WHATSAPP_DEFAULT_CAP || 80);
const MAX_ATTEMPTS = 3;

export function todayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** كل البوتات وحالتها. */
export async function listSenders() {
  return prisma.whatsAppSender.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }] });
}

/** إضافة بوت. */
export async function addSender({ label, phone, endpoint, token, dailyCap }) {
  const clean = String(phone || '').replace(/[^\d+]/g, '');
  if (!clean) throw new Error('رقم البوت مطلوب');
  return prisma.whatsAppSender.create({
    data: {
      label: String(label || clean).slice(0, 60),
      phone: clean,
      endpoint: endpoint ? String(endpoint) : null,
      token: token ? String(token) : null,
      dailyCap: Math.max(1, Math.min(1000, Number(dailyCap) || DEFAULT_DAILY_CAP)),
      dayKey: todayKey(),
    },
  });
}

export async function updateSender(id, data) {
  const patch = {};
  if (data.isActive !== undefined) patch.isActive = Boolean(data.isActive);
  if (data.dailyCap !== undefined) patch.dailyCap = Math.max(1, Math.min(1000, Number(data.dailyCap) || DEFAULT_DAILY_CAP));
  if (data.label !== undefined) patch.label = String(data.label).slice(0, 60);
  return prisma.whatsAppSender.update({ where: { id }, data: patch });
}

export async function removeSender(id) {
  return prisma.whatsAppSender.delete({ where: { id } });
}

/** بوت متاح: شغال، وعدّاده اليومي لسه فيه مساحة، والأقل استخدامًا الأول. */
export async function pickSender({ exclude = [] } = {}) {
  const key = todayKey();
  const skip = new Set(exclude.filter(Boolean));
  const senders = await prisma.whatsAppSender.findMany({ where: { isActive: true } });
  const available = senders
    .map((sender) => (sender.dayKey === key ? sender : { ...sender, sentToday: 0 }))
    .filter((sender) => sender.sentToday < sender.dailyCap && !skip.has(sender.id))
    .sort((a, b) => a.sentToday - b.sentToday || a.createdAt - b.createdAt);
  return available[0] || null;
}

/** حط رسالة في الطابور (لكل مستلم رسالة). */
export async function enqueue({ toPhone, body, kind = 'broadcast', userId = null, broadcastId = null, scheduledAt = null }) {
  const phone = String(toPhone || '').replace(/[^\d+]/g, '');
  if (!phone || !body) return null;
  return prisma.outboundMessage.create({
    data: { toPhone: phone, body: String(body), kind, userId, broadcastId, scheduledAt },
  });
}

/**
 * تنفيذ الطابور: بيسحب الرسائل المستحقة ويوزّعها على البوتات.
 * بيرجع ملخص: اتبعت كام، فشل كام، وفضل كام في الطابور.
 */
export async function drainQueue({ limit = 50 } = {}) {
  const now = new Date();
  const due = await prisma.outboundMessage.findMany({
    where: {
      status: 'queued',
      attempts: { lt: MAX_ATTEMPTS },
      OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const message of due) {
    // في إعادة المحاولة بنستثني البوت اللي فشل قبل كده لنفس الرسالة
    const sender = await pickSender({ exclude: message.attempts > 0 ? [message.senderId] : [] });
    if (!sender) {
      // مفيش بوت متاح (مفيش بوت مربوط أو الكل وصل حده) — الرسالة تفضل مستنية
      skipped += 1;
      continue;
    }

    const url = sender.endpoint || process.env.WHATSAPP_SENDER_URL || '';
    if (!url) {
      // المنصة شغالة من غير بوتات: الرسالة بتفضل في الطابور لحد ما بوت يتوصل
      skipped += 1;
      continue;
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(sender.token ? { authorization: `Bearer ${sender.token}` } : {}),
        },
        body: JSON.stringify({ to: message.toPhone, message: message.body, sender: sender.phone }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`sender ${sender.phone} returned ${res.status}`);

      const key = todayKey();
      await prisma.$transaction([
        prisma.outboundMessage.update({ where: { id: message.id }, data: { status: 'sent', sentAt: new Date(), senderId: sender.id, attempts: { increment: 1 } } }),
        prisma.whatsAppSender.update({
          where: { id: sender.id },
          data: {
            sentToday: sender.dayKey === key ? { increment: 1 } : 1,
            dayKey: key,
            sentTotal: { increment: 1 },
            lastSentAt: new Date(),
            lastError: null,
          },
        }),
      ]);
      sent += 1;
    } catch (error) {
      // فشل: نسجّل المحاولة، والرسالة تفضل queued لحد ما تتحاول على بوت تاني
      const attempts = message.attempts + 1;
      await prisma.outboundMessage.update({
        where: { id: message.id },
        data: {
          attempts,
          error: String(error.message || error).slice(0, 200),
          status: attempts >= MAX_ATTEMPTS ? 'failed' : 'queued',
          senderId: sender.id,
        },
      });
      await prisma.whatsAppSender.update({ where: { id: sender.id }, data: { lastError: String(error.message || error).slice(0, 200) } });
      failed += 1;
    }
  }

  const queued = await prisma.outboundMessage.count({ where: { status: 'queued' } });
  return { picked: due.length, sent, failed, skipped, queued };
}

/**
 * رسالة تلقائية لمستخدم معيّن: بتحطها في الطابور لو عنده رقم،
 * ولو مفيش بوت مربوط بتفضل مستنية (والإشعار الجوهري بيوصل في كل الأحوال).
 */
export async function enqueueForUser(userId, { title, body, kind = 'reminder' }) {
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user?.phone) return null;
  return enqueue({ toPhone: user.phone, body: body || title, kind, userId });
}
