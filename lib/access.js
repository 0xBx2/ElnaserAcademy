import { prisma } from './db.js';
import { courseInTrack, scopeTrack } from './grade-scope.js';

/**
 * اشتراك المادة الساري (خطة مادة أو الباقة الكاملة) — المصدر التاني للوصول
 * جنب أكواد الدروس القديمة.
 */
export async function activeSubscriptionFor(userId, subjectId) {
  if (!userId || !subjectId) return null;
  const rows = await prisma.subjectSubscription.findMany({
    // اشتراك الحصة الواحدة مش بيفتح المادة: بيفتح حصته بس (بيتفحص في lessonAccess)
    where: { userId, status: 'approved', plan: { in: ['subject', 'full'] }, OR: [{ subjectId }, { plan: 'full' }] },
    orderBy: { createdAt: 'desc' },
  });
  return rows.find((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now()) || null;
}

/** اشتراك ساري على حصة واحدة بالذات (خطة «حصة»). */
export async function activeLessonSubscription(userId, lessonId) {
  if (!userId || !lessonId) return null;
  const rows = await prisma.subjectSubscription.findMany({
    where: { userId, status: 'approved', plan: 'lesson', lessonId },
    orderBy: { createdAt: 'desc' },
  });
  return rows.find((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now()) || null;
}

/** المواد اللي الطالب مشترك فيها فعليًا (مادة/مادة + باقة كاملة). */
export async function subscribedSubjectIds(userId) {
  if (!userId) return { ids: [], full: false };
  const rows = await prisma.subjectSubscription.findMany({
    // اشتراك الحصة مش بيدخل في «مواد الطالب»
    where: { userId, status: 'approved', plan: { in: ['subject', 'full'] } },
    select: { subjectId: true, plan: true, expiresAt: true },
  });
  const live = rows.filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now());
  return { ids: [...new Set(live.map((r) => r.subjectId).filter(Boolean))], full: live.some((r) => r.plan === 'full') };
}

/**
 * هل الطالب عنده وصول لدرس؟
 * - الأدمن دايمًا داخل.
 * - الاشتراك لازم يكون موجود ومش منتهي.
 */
export async function courseAccess(user, courseId) {
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };

  // نطاق المرحلة والصف: الطالب مابياخدش وصول لكورس من مرحلة أو صف تاني، حتى لو مشترك فيه
  const track = scopeTrack(user);
  if (track) {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { grade: true, stage: true } });
    if (course && !courseInTrack(course, track)) return { allowed: false, reason: 'grade' };
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
  });

  if (!enrollment) {
    // مفيش كود/اشتراك درس — نشوف اشتراك المادة أو الباقة الكاملة
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { subjectId: true } });
    const sub = await activeSubscriptionFor(user.id, course?.subjectId);
    if (sub) return { allowed: true, reason: 'subscription', subscription: sub };
    return { allowed: false, reason: 'none' };
  }
  if (enrollment.expiresAt && enrollment.expiresAt.getTime() < Date.now()) {
    return { allowed: false, reason: 'expired', enrollment };
  }
  return { allowed: true, reason: 'enrolled', enrollment };
}

/** كل الدروس اللي الطالب مشترك فيها (مع بيانات الدرس) — بالكود أو باشتراك المادة. */
export async function activeEnrollments(userId) {
  const rows = await prisma.enrollment.findMany({
    where: { userId },
    include: { course: true },
    orderBy: { createdAt: 'desc' },
  });
  const live = rows.filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now());

  // اشتراك المادة أو الباقة الكاملة بيفتح كورساتها حتى لو مفيش Enrollment صف
  const subs = await subscribedSubjectIds(userId);
  if (subs.full || subs.ids.length) {
    const courses = await prisma.course.findMany({
      where: { isPublished: true, ...(subs.full ? {} : { subjectId: { in: subs.ids } }) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const have = new Set(live.map((row) => row.courseId));
    for (const course of courses) {
      if (have.has(course.id)) continue;
      live.push({ id: `sub-${course.id}`, userId, courseId: course.id, course, source: 'subscription', createdAt: new Date() });
    }
  }
  return live;
}

/** الحصص اللي الطالب خلّصها في درس معين. */
export async function completedLessonIds(userId, courseId) {
  const rows = await prisma.lessonProgress.findMany({
    where: { userId, courseId },
    select: { lessonId: true },
  });
  return new Set(rows.map((r) => r.lessonId));
}

/** تقدم الطالب في درس: عدد الحصص اللي خلّصها من الإجمالي. */
export async function courseProgress(userId, courseId) {
  const [total, done] = await Promise.all([
    prisma.lesson.count({ where: { courseId } }),
    prisma.lessonProgress.count({ where: { userId, courseId } }),
  ]);
  // ممكن done يبقى أكبر من total لو حصة اتشالت بعد ما الطالب خلّصها
  return { total, done, percent: total ? Math.min(100, Math.round((done / total) * 100)) : 0 };
}

/** هل الطالب اشترى الحصة لوحده من رصيده؟ */
export async function hasLessonPurchase(userId, lessonId) {
  if (!userId) return false;
  const row = await prisma.lessonPurchase.findUnique({
    where: { userId_lessonId: { userId, lessonId } },
    select: { id: true },
  });
  return Boolean(row);
}

/**
 * وصول لحصة واحدة — المصدر الوحيد للحقيقة: اشتراك الكورس، أو حصة مجانية،
 * أو حصة مشتراة لوحدها (من الرصيد أو بكود حصة/كوتة).
 * بتقبل الحصة ككائن أو كمعرّف.
 */
export async function lessonAccess(user, lesson) {
  const row =
    lesson && typeof lesson === 'object' && lesson.courseId
      ? lesson
      : await prisma.lesson.findUnique({
          where: { id: String(lesson?.id || lesson || '') },
          select: { id: true, courseId: true, isFree: true, course: { select: { isPublished: true, grade: true, stage: true } } },
        });
  if (!row) return { allowed: false, reason: 'missing' };

  // نطاق المرحلة والصف بيتفرض قبل أي حاجة تانية: حصة مجانية من مرحلة أو صف تاني برضه مقفولة
  const track = scopeTrack(user);
  if (track) {
    const course = row.course && 'grade' in row.course
      ? row.course
      : await prisma.course.findUnique({ where: { id: row.courseId }, select: { grade: true, stage: true } });
    if (course && !courseInTrack(course, track)) return { allowed: false, reason: 'grade' };
  }

  if (row.isFree) return { allowed: true, reason: 'free' };
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };
  if (user.isActive === false) return { allowed: false, reason: 'inactive' };
  // حساب مش متأكد بريده مابيفتحش محتوى
  if (user.emailVerified === false && user.verifyMethod !== 'admin') return { allowed: false, reason: 'unverified' };
  // حصة في كورس مش منشور مابتعرضش للطلاب
  if (row.course && row.course.isPublished === false) return { allowed: false, reason: 'unpublished' };

  const course = await courseAccess(user, row.courseId);
  if (course.allowed) return { allowed: true, reason: course.reason };

  if (await hasLessonPurchase(user.id, row.id)) return { allowed: true, reason: 'purchase' };
  // اشتراك الحصة الواحدة: بيفتح الحصة دي بس، وبينتهي بانتهاء الاشتراك
  if (await activeLessonSubscription(user.id, row.id)) return { allowed: true, reason: 'lesson-subscription' };
  return { allowed: false, reason: course.reason === 'expired' ? 'expired' : 'locked' };
}


/**
 * وصول لامتحان: الكورس كله، أو الحصة اللي الامتحان تابع لها.
 * امتحان مربوط بحصة مشتراة (شراء حصة أو اشتراك حصة) بيتفتح لصاحبها،
 * حتى لو الكورس نفسه مش مفتوح.
 */
export async function examAccess(user, exam) {
  if (!exam) return { allowed: false, reason: 'missing' };
  const course = await courseAccess(user, exam.courseId);
  if (course.allowed) return course;
  if (exam.lessonId) {
    const lesson = await lessonAccess(user, exam.lessonId);
    if (lesson.allowed) return { allowed: true, reason: 'lesson' };
  }
  return course;
}


/* ======================= نطاق الأدمن (super / subject) ======================= */

/**
 * نطاق الأدمن من سجل المستخدم نفسه: مستوى + مادة.
 * super = كل المواد، subject = مادة واحدة بس.
 */
export function adminScope(user) {
  if (!user || user.role !== 'admin') return null;
  // مش بنفترض صلاحية من غير تصريح: المستوى لازم يكون مكتوب صريح.
  // حساب أدمن من غير مستوى (أو أدمن مادة من غير مادة) مالوش نطاق، وبيترفض.
  if (user.adminLevel === 'super') return { level: 'super', subjectId: null };
  if (user.adminLevel === 'subject' && user.adminSubjectId) {
    return { level: 'subject', subjectId: user.adminSubjectId };
  }
  return null;
}

export function isSuperAdmin(user) {
  const scope = adminScope(user);
  return Boolean(scope && scope.level === 'super');
}

/** هل الأدمن ده يقدر يدير المادة دي؟ super دايمًا، subject لمادته بس. */
export function canManageSubject(user, subjectId) {
  const scope = adminScope(user);
  if (!scope) return false;
  if (scope.level === 'super') return true;
  if (!scope.subjectId || !subjectId) return false;
  return scope.subjectId === String(subjectId);
}

/** نفس السؤال بس بكورس: بنقرا مادة الكورس الأول. */
export async function canManageCourse(user, courseId) {
  const scope = adminScope(user);
  if (!scope) return false;
  if (scope.level === 'super') return true;
  const course = await prisma.course.findUnique({ where: { id: String(courseId || '') }, select: { subjectId: true } });
  return Boolean(course) && canManageSubject(user, course.subjectId);
}


/** هل الأدمن ده يقدر يتصرف في الطالب ده؟ super دايمًا، وأدمن المادة لطلاب مادته بس. */
export async function canManageStudent(user, studentId) {
  const scope = adminScope(user);
  if (!scope) return false;
  if (scope.level === 'super') return true;
  if (!scope.subjectId || !studentId) return false;
  const row = await prisma.enrollment.findFirst({
    where: { userId: String(studentId), course: { subjectId: scope.subjectId } },
    select: { id: true },
  });
  return Boolean(row);
}

/** نفس السؤال للاشتراك: مادة الكورس لازم تكون ضمن نطاق الأدمن. */
export async function canManageEnrollmentCourse(user, courseId) {
  const scope = adminScope(user);
  if (!scope) return false;
  if (scope.level === 'super') return true;
  if (!scope.subjectId || !courseId) return false;
  const course = await prisma.course.findUnique({ where: { id: String(courseId) }, select: { subjectId: true } });
  return Boolean(course) && course.subjectId === scope.subjectId;
}
