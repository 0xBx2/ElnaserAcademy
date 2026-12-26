'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار الوصول للامتحان بكود/شراء حصة + تصريف الأكواد:
 * - امتحان مربوط بحصة مشتراة بيفتح لصاحبها بس.
 * - كود سنة تانية مايتصرفش لطالب سنة أولى، وكود مرحلة تانية مايتصرفش لطالب من مرحلة أولى.
 * - كود الاستخدام الواحد بيتصرف مرة واحدة حتى مع طلبين متزامنين.
 */

const { PrismaClient } = require('@prisma/client');
const access = require('../lib/access.js');
const codes = require('../lib/codes-redeem.js');
const { applySqlitePragmas } = require('../lib/db-pragmas.js');

const prisma = new PrismaClient();
const STAMP = Date.now().toString(36);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  try {
    // نفس إعدادات SQLite اللي التطبيق بيستخدمها
    await applySqlitePragmas(prisma);
    const subject = await prisma.subject.create({ data: { slug: `ex-${STAMP}`, name: `مادة ${STAMP}`, nameEn: 'T', sortOrder: 98 } });
    const teacher = await prisma.teacher.create({ data: { subjectId: subject.id, name: `م ${STAMP}`, title: 'مدرس' } });
    const course = await prisma.course.create({
      data: { subjectId: subject.id, teacherId: teacher.id, title: `كورس ${STAMP}`, grade: '1', stage: 'general', price: 300, isPublished: true },
    });
    const lesson = await prisma.lesson.create({ data: { courseId: course.id, title: `حصة ${STAMP}`, isFree: false } });
    const otherLesson = await prisma.lesson.create({ data: { courseId: course.id, title: `حصة تانية ${STAMP}`, isFree: false } });
    const exam = await prisma.exam.create({ data: { courseId: course.id, lessonId: lesson.id, title: `امتحان ${STAMP}`, isPublished: true } });

    const buyer = await prisma.user.create({
      data: {
        name: `مشتري ${STAMP}`, phone: `+2012${String(Date.now()).slice(-8)}`, role: 'student', passwordHash: 'x',
        grade: '1', stage: 'general', emailVerified: true, verifyMethod: 'admin', isActive: true,
      },
    });
    const stranger = await prisma.user.create({
      data: {
        name: `غريب ${STAMP}`, phone: `+2013${String(Date.now()).slice(-8)}`, role: 'student', passwordHash: 'x',
        grade: '1', stage: 'general', emailVerified: true, verifyMethod: 'admin', isActive: true,
      },
    });

    // 1) امتحان على حصة مشتراة
    await prisma.lessonPurchase.create({ data: { userId: buyer.id, lessonId: lesson.id, amount: 300 } });
    const bought = await access.examAccess(buyer, exam);
    check('امتحان حصة مشتراة مفتوح لصاحبها', bought.allowed === true, JSON.stringify(bought));
    const otherLessonAccess = await access.lessonAccess(buyer, otherLesson.id);
    check('حصة تانية في نفس الكورس لسه مقفولة', otherLessonAccess.allowed === false, JSON.stringify(otherLessonAccess));
    const strangerExam = await access.examAccess(stranger, exam);
    check('امتحان الحصة مقفول على غير المشتري', strangerExam.allowed === false, JSON.stringify(strangerExam));

    // 2) كود سنة تانية لطالب سنة أولى
    const wrongYear = await prisma.code.create({
      data: { code: `WRONGYEAR${STAMP}`.toUpperCase(), scope: 'year', year: '2', maxUses: 1, isActive: true },
    });
    let yearError = '';
    try {
      await prisma.$transaction(async (tx) => codes.redeemLessonWithCode(tx, { codeId: wrongYear.id, user: stranger, lessonId: otherLesson.id }));
    } catch (error) {
      yearError = error.message;
    }
    check('كود سنة تانية بيترفض لطالب سنة أولى', yearError === 'YEAR', yearError);

    // 3) كود مرحلة تانية لنفس السنة
    const azharCourse = await prisma.course.create({
      data: { subjectId: subject.id, teacherId: teacher.id, title: `كورس أزهر ${STAMP}`, grade: '1', stage: 'azhar', price: 300, isPublished: true },
    });
    const azharLesson = await prisma.lesson.create({ data: { courseId: azharCourse.id, title: `حصة أزهر ${STAMP}`, isFree: false } });
    const sameYear = await prisma.code.create({
      data: { code: `STAGE${STAMP}`.toUpperCase(), scope: 'year', year: '1', maxUses: 1, isActive: true },
    });
    let stageError = '';
    try {
      await prisma.$transaction(async (tx) => codes.redeemLessonWithCode(tx, { codeId: sameYear.id, user: stranger, lessonId: azharLesson.id }));
    } catch (error) {
      stageError = error.message;
    }
    check('كود سنة أولى مايتصرفش على حصة مرحلة تانية', stageError === 'YEAR', stageError);

    // 4) كود استخدام واحد مع طلبين متزامنين
    const single = await prisma.code.create({
      data: { code: `ONCE${STAMP}`.toUpperCase(), scope: 'year', year: '1', maxUses: 1, isActive: true },
    });
    const attempt = () => codes.redeemLessonWithRetry(prisma, { codeId: single.id, user: stranger, lessonId: otherLesson.id });
    const results = await Promise.allSettled([attempt(), attempt()]);
    const okCount = results.filter((r) => r.status === 'fulfilled').length;
    const redemptions = await prisma.redemption.count({ where: { codeId: single.id } });
    const after = await prisma.code.findUnique({ where: { id: single.id }, select: { uses: true } });
    check('كود الاستخدام الواحد اتصرف مرة واحدة بس', okCount === 1, `نجح=${okCount}`);
    check('سجل الاسترداد فيه صف واحد', redemptions === 1, String(redemptions));
    check('عداد استخدام الكود = ١', after.uses === 1, String(after.uses));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
