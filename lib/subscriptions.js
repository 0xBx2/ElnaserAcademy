import { prisma } from './db.js';
import { scopeTrack } from './grade-scope.js';

/**
 * الاشتراك في مادة: الطالب بيختار السنة والمادة والمدرّس (أو أكتر)،
 * الطلب بيفضل pending لحد ما الأدمن يوافق، وبعدها الدروس بتتفتح.
 * مفيش أي مادة أو مدرّس مكتوبين في الكود — كله من قاعدة البيانات.
 */

export const PLANS = { full: 'full', subject: 'subject', lesson: 'lesson' };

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

/**
 * سعر الاشتراك من السيرفر: سعر كورس الحصة للحصة الواحدة، وسعر الخطة من
 * الإعدادات (priceFull / priceSubject). أي سعر جاي من الفورم بيتم تجاهله.
 */
export async function serverPrice(plan, { subjectId = null, lessonId = null } = {}) {
  if (plan === PLANS.lesson && lessonId) {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { course: { select: { price: true } } },
    });
    return Math.max(0, Math.trunc(Number(lesson?.course?.price) || 0));
  }
  const key = plan === PLANS.full ? 'priceFull' : 'priceSubject';
  const row = await prisma.setting.findUnique({ where: { key } }).catch(() => null);
  return Math.max(0, Math.trunc(Number(row?.value) || 0));
}

/** مدة الاشتراك بالأيام (من البيئة، والافتراضي ٣٠ يوم للمادة والباقة). */
export function planDays(plan) {
  if (plan === PLANS.lesson) return 0; // حصة واحدة: مفيش انتهاء
  const value = Number(process.env[plan === PLANS.full ? 'SUB_FULL_DAYS' : 'SUB_SUBJECT_DAYS'] || 30);
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 30;
}

/** طلب اشتراك جديد — بيرفض لو فيه طلب ساري لنفس المادة. */
export async function requestSubscription({ userId, subjectId, teacherIds = [], stage, grade, note, plan = PLANS.subject, lessonId = null }) {
  if (!userId) throw new Error('لازم تسجل دخول الأول');
  if (!Object.values(PLANS).includes(plan)) throw new Error('نوع الاشتراك غير معروف');
  if (plan === PLANS.lesson && !lessonId) throw new Error('اختار الحصة');
  if (plan !== PLANS.full && !subjectId) throw new Error('اختار المادة');

  if (plan !== PLANS.full) {
    const subject = await prisma.subject.findUnique({ where: { id: subjectId }, select: { id: true } });
    if (!subject) throw new Error('المادة مش موجودة');
  }

  const candidates = await prisma.subjectSubscription.findMany({
    where: {
      userId,
      ...(plan === PLANS.full ? { plan: PLANS.full } : { subjectId, plan }),
      ...(plan === PLANS.lesson ? { lessonId } : {}),
      status: { in: [SUB_STATUS.pending, SUB_STATUS.approved] },
    },
    select: { id: true, status: true, expiresAt: true },
  });
  // الاشتراك المنتهي مايمنعش طلب جديد — بس الطلب المستني أو الساري بيمنع
  const existing = candidates.find(
    (row) => row.status === SUB_STATUS.pending || !row.expiresAt || row.expiresAt.getTime() > Date.now()
  );
  if (existing) return { ok: false, reason: existing.status === SUB_STATUS.pending ? 'pending-exists' : 'already-subscribed', id: existing.id };

  // المدرّس لازم يكون تابع للمادة نفسها
  const valid = teacherIds.length
    ? await prisma.teacher.findMany({ where: { id: { in: teacherIds }, subjectId }, select: { id: true } })
    : [];

  const row = await prisma.subjectSubscription.create({
    data: {
      userId,
      plan,
      subjectId: plan === PLANS.full ? null : subjectId,
      lessonId: plan === PLANS.lesson ? lessonId : null,
      // السعر محسوب على السيرفر — الفورم مايحددش فلوس
      price: await serverPrice(plan, { subjectId, lessonId }),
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

  // تاريخ الانتهاء بيتحسب وقت الموافقة على السيرفر (مش من الطلب)
  const days = planDays(sub.plan);
  const expiresAt = days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;

  // حصة واحدة: بتفتح الحصة دي بس. مفيش Enrollment للكورس كله —
  // الصلاحية بتيجي من الاشتراك نفسه (plan='lesson' + lessonId) في lessonAccess.
  if (sub.plan === PLANS.lesson) {
    if (!sub.lessonId) throw new Error('طلب الحصة من غير حصة محددة');
    const lesson = await prisma.lesson.findUnique({
      where: { id: sub.lessonId },
      select: { id: true, course: { select: { isPublished: true } } },
    });
    if (!lesson) throw new Error('الحصة مش موجودة');
    if (lesson.course && lesson.course.isPublished === false) throw new Error('الحصة مش منشورة');

    await prisma.subjectSubscription.update({
      where: { id },
      data: { status: SUB_STATUS.approved, decidedBy: adminId || null, decidedAt: new Date(), expiresAt },
    });
    return { ok: true, courses: 0, lessons: 1 };
  }

  const courses = await prisma.course.findMany({
    where: {
      ...(sub.plan === PLANS.full ? {} : { subjectId: sub.subjectId }),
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
      data: { status: SUB_STATUS.approved, decidedBy: adminId || null, decidedAt: new Date(), expiresAt },
    }),
    ...courses.map((c) =>
      prisma.enrollment.upsert({
        where: { userId_courseId: { userId: sub.userId, courseId: c.id } },
        // التجديد بيمدّ الصلاحية: اشتراك قديم منتهي مايمنعش الاشتراك الجديد
        update: { expiresAt },
        create: { userId: sub.userId, courseId: c.id, source: 'admin', expiresAt },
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
