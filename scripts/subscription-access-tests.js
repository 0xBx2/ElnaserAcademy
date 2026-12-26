'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار صلاحيات الاشتراك:
 * - اشتراك «حصة» بيفتح الحصة دي بس، ومابيعملش Enrollment للكورس كله.
 * - السعر بيتحسب على السيرفر (سعر الكورس)، وأي سعر في الفورم بيتجاهل.
 * - اشتراك المادة بيدّي Enrollment بتاريخ انتهاء محسوب على السيرفر.
 * - Enrollment منتهي مايمنعش اشتراك جديد، والاشتراك المنتهي مابيفتحش.
 */

const { PrismaClient } = require('@prisma/client');
const subs = require('../lib/subscriptions.js');
const access = require('../lib/access.js');

const prisma = new PrismaClient();
const STAMP = Date.now().toString(36);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const created = { users: [], courses: [] };
  try {
    const subject = await prisma.subject.create({ data: { slug: `sub-${STAMP}`, name: `مادة ${STAMP}`, nameEn: 'Test', sortOrder: 99 } });
    const teacher = await prisma.teacher.create({ data: { subjectId: subject.id, name: `مدرس ${STAMP}`, title: 'مدرس' } });
    const course = await prisma.course.create({
      data: { subjectId: subject.id, teacherId: teacher.id, title: `كورس ${STAMP}`, price: 500, isPublished: true },
    });
    created.courses.push(course.id);
    const lessonA = await prisma.lesson.create({ data: { courseId: course.id, title: `حصة أ ${STAMP}`, isFree: false } });
    const lessonB = await prisma.lesson.create({ data: { courseId: course.id, title: `حصة ب ${STAMP}`, isFree: false } });
    const student = await prisma.user.create({
      data: {
        name: `طالب ${STAMP}`, phone: `+2011${String(Date.now()).slice(-8)}`, role: 'student',
        passwordHash: 'x', grade: '1', stage: 'general', emailVerified: true, verifyMethod: 'admin', isActive: true,
      },
    });
    created.users.push(student.id);

    // 1) اشتراك حصة واحدة
    const req = await subs.requestSubscription({ userId: student.id, subjectId: subject.id, plan: 'lesson', lessonId: lessonA.id });
    const row = await prisma.subjectSubscription.findUnique({ where: { id: req.id } });
    check('سعر الحصة من سعر الكورس على السيرفر', row.price === 500, String(row.price));
    await subs.approveSubscription(req.id, null);

    const enrollments = await prisma.enrollment.count({ where: { userId: student.id, courseId: course.id } });
    check('اشتراك الحصة مابيعملش Enrollment للكورس', enrollments === 0, String(enrollments));

    const a = await access.lessonAccess(student, lessonA.id);
    check('الحصة المشتراة مفتوحة', a.allowed === true && a.reason === 'lesson-subscription', JSON.stringify(a));
    const b = await access.lessonAccess(student, lessonB.id);
    check('حصة تانية في نفس الكورس مقفولة', b.allowed === false, JSON.stringify(b));
    const courseAccess = await access.courseAccess(student, course.id);
    check('الكورس كله مش مفتوح باشتراك حصة', courseAccess.allowed === false, JSON.stringify(courseAccess));
    const subjectIds = await access.subscribedSubjectIds(student.id);
    check('المادة مش داخلة في مواد الطالب', !subjectIds.ids.includes(subject.id), JSON.stringify(subjectIds));

    // 2) اشتراك المادة: Enrollment بتاريخ انتهاء
    const sub2 = await subs.requestSubscription({ userId: student.id, subjectId: subject.id, plan: 'subject' });
    await subs.approveSubscription(sub2.id, null);
    const enrollment = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: student.id, courseId: course.id } } });
    const daysLeft = enrollment?.expiresAt ? Math.round((enrollment.expiresAt - Date.now()) / 86400000) : -1;
    check('اشتراك المادة بيدّي Enrollment بتاريخ انتهاء', Boolean(enrollment?.expiresAt) && daysLeft >= 29 && daysLeft <= 31, `days=${daysLeft}`);
    const b2 = await access.lessonAccess(student, lessonB.id);
    check('اشتراك المادة بيفتح باقي الحصص', b2.allowed === true, JSON.stringify(b2));

    // 3) اشتراك منتهي مايفتحش، وجديد بيفتح
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { expiresAt: new Date(Date.now() - 86400000) } });
    // الاشتراك نفسه انتهى كمان — ده اللي المفروض مايمنعش طلب جديد
    await prisma.subjectSubscription.update({ where: { id: sub2.id }, data: { expiresAt: new Date(Date.now() - 86400000) } });
    const expired = await access.courseAccess(student, course.id);
    check('Enrollment منتهي مقفول', expired.allowed === false && expired.reason === 'expired', JSON.stringify(expired));

    const sub3 = await subs.requestSubscription({ userId: student.id, subjectId: subject.id, plan: 'subject' });
    check('طلب جديد بعد الانتهاء مقبول', sub3.ok === true, JSON.stringify(sub3));
    await subs.approveSubscription(sub3.id, null);
    const renewed = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: student.id, courseId: course.id } } });
    const renewedDays = renewed?.expiresAt ? Math.round((renewed.expiresAt - Date.now()) / 86400000) : -1;
    check('التجديد مدّ الصلاحية (الانتهاء القديم ماوقفش)', renewedDays >= 29, `days=${renewedDays}`);

    // 4) اشتراك حصة منتهي
    const lessonSub = await prisma.subjectSubscription.findUnique({ where: { id: req.id } });
    await prisma.subjectSubscription.update({ where: { id: lessonSub.id }, data: { expiresAt: new Date(Date.now() - 86400000) } });
    await prisma.enrollment.deleteMany({ where: { userId: student.id, courseId: course.id } });
    await prisma.subjectSubscription.updateMany({ where: { userId: student.id, plan: { in: ['subject', 'full'] } }, data: { expiresAt: new Date(Date.now() - 86400000) } });
    const afterExpiry = await access.lessonAccess(student, lessonA.id);
    check('اشتراك الحصة المنتهي مابيفتحش الحصة', afterExpiry.allowed === false, JSON.stringify(afterExpiry));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
