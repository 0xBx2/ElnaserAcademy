import { prisma } from './db';
import { scopeTrack } from './grade-scope';

/**
 * الاشتراك في مادة: الطالب بيختار السنة والمادة والمدرّس (أو أكتر)،
 * الطلب بيفضل pending لحد ما الأدمن يوافق، وبعدها الدروس بتتفتح.
 * مفيش أي مادة أو مدرّس مكتوبين في الكود — كله من قاعدة البيانات.
 */

export const SUB_STATUS = { pending: 'pending', approved: 'approved', rejected: 'rejected', canceled: 'canceled' };

/** السنة الدراسية للطالب (أزهر/عام + الصف) من حسابه. */
export function studentTrack(user) {
  return scopeTrack(user) || {};
}

/** المدرّسون المتاحون لمادة معيّنة، بالسعر لو محدد. */
export async function subjectTeachers(subjectId) {
  return prisma.teacher.findMany({
    where: { subjectId, isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, name: true, title: true, bio: true, photo: true },
  });
}

/** اشتراكات الطالب (كل الحالات) — للعرض في حسابه. */
export async function mySubscriptions(userId) {
  if (!userId) return [];
  return prisma.subjectSubscription.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      subject: { select: { id: true, name: true, slug: true } },
      teachers: { include: { teacher: { select: { id: true, name: true } } } },
    },
  });
}

/** المواد اللي الطالب مشترك فيها فعليًا (موافق عليها ولسه سارية). */
export async function activeSubjectIds(userId) {
  if (!userId) return [];
  const rows = await prisma.subjectSubscription.findMany({
    where: { userId, status: SUB_STATUS.approved },
    select: { subjectId: true, expiresAt: true },
  });
  return [...new Set(rows.filter((r) => !r.expiresAt || r.expiresAt.getTime() > Date.now()).map((r) => r.subjectId))];
}

/** هل الطالب عنده اشتراك ساري في المادة دي؟ */
export async function canAccessSubject(user, subjectId) {
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };
  const row = await prisma.subjectSubscription.findFirst({
    where: { userId: user.id, subjectId, status: SUB_STATUS.approved },
    orderBy: { createdAt: 'desc' },
  });
  if (!row) return { allowed: false, reason: 'no-subscription' };
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return { allowed: false, reason: 'expired' };
  return { allowed: true, reason: 'subscribed', subscription: row };
}

/** طلب اشتراك جديد — بيرفض لو فيه طلب ساري لنفس المادة. */
export async function requestSubscription({ userId, subjectId, teacherIds = [], stage, grade, note }) {
  if (!userId) throw new Error('لازم تسجل دخول الأول');
  if (!subjectId) throw new Error('اختار المادة');

  const subject = await prisma.subject.findUnique({ where: { id: subjectId }, select: { id: true } });
  if (!subject) throw new Error('المادة مش موجودة');

  const existing = await prisma.subjectSubscription.findFirst({
    where: { userId, subjectId, status: { in: [SUB_STATUS.pending, SUB_STATUS.approved] } },
    select: { id: true, status: true },
  });
  if (existing) return { ok: false, reason: existing.status === SUB_STATUS.pending ? 'pending-exists' : 'already-subscribed', id: existing.id };

  // المدرّس لازم يكون تابع للمادة نفسها
  const valid = teacherIds.length
    ? await prisma.teacher.findMany({ where: { id: { in: teacherIds }, subjectId }, select: { id: true } })
    : [];

  const row = await prisma.subjectSubscription.create({
    data: {
      userId,
      subjectId,
      stage: stage || null,
      grade: grade || null,
      note: note || null,
      status: SUB_STATUS.pending,
      teachers: { create: valid.map((t) => ({ teacherId: t.id })) },
    },
  });
  return { ok: true, id: row.id };
}

/**
 * موافقة الأدمن: بتحوّل الطلب لاشتراك ساري، وبتفتح كل كورسات المادة
 * اللي تخص سنة الطالب والمدرّسين المختارين (Enrollment لكل كورس).
 */
export async function approveSubscription(id, adminId) {
  const sub = await prisma.subjectSubscription.findUnique({
    where: { id },
    include: { teachers: { select: { teacherId: true } } },
  });
  if (!sub) throw new Error('الطلب مش موجود');

  const teacherIds = sub.teachers.map((t) => t.teacherId);
  const courses = await prisma.course.findMany({
    where: {
      subjectId: sub.subjectId,
      isPublished: true,
      ...(teacherIds.length ? { teacherId: { in: teacherIds } } : {}),
      ...(sub.grade ? { OR: [{ grade: sub.grade }, { grade: null }] } : {}),
      ...(sub.stage ? { OR: [{ stage: sub.stage }, { stage: null }] } : {}),
    },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.subjectSubscription.update({
      where: { id },
      data: { status: SUB_STATUS.approved, decidedBy: adminId || null, decidedAt: new Date() },
    }),
    ...courses.map((c) =>
      prisma.enrollment.upsert({
        where: { userId_courseId: { userId: sub.userId, courseId: c.id } },
        update: {},
        create: { userId: sub.userId, courseId: c.id, source: 'admin' },
      }),
    ),
  ]);

  return { ok: true, courses: courses.length };
}

/** رفض أو إلغاء طلب. */
export async function decideSubscription(id, status, adminId) {
  if (![SUB_STATUS.rejected, SUB_STATUS.canceled].includes(status)) throw new Error('حالة غير معروفة');
  return prisma.subjectSubscription.update({
    where: { id },
    data: { status, decidedBy: adminId || null, decidedAt: new Date() },
  });
}

/** كل الطلبات للأدمن، مع الطالب والمادة والمدرّسين. */
export async function allSubscriptions({ status } = {}) {
  return prisma.subjectSubscription.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      user: { select: { id: true, name: true, phone: true } },
      subject: { select: { id: true, name: true } },
      teachers: { include: { teacher: { select: { id: true, name: true } } } },
    },
  });
}
