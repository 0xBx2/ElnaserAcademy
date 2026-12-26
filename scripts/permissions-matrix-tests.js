'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * مصفوفة الصلاحيات: خمس أدوار × الأكشنات والمسارات الحساسة.
 *
 *   سوبر أدمن · أدمن مادة · طالب · ولي أمر · زائر
 *
 * الحالات المطلوبة في المراجعة: أدمن مادة بيحاول يعدّل/يشوف مادة تانية،
 * طالب بيحاول يفتح محتوى مرحلة تانية، ولي أمر بيحاول يوصل لطالب مش مرتبط بيه،
 * وزائر بينادي API محمية.
 */

const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const access = require('../lib/access.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const STAMP = Date.now().toString(36);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const phone = (n) => `+2010${String(Date.now()).slice(-6)}${n}`;

async function makeUser({ role = 'student', level = null, subjectId = null, grade = '1', stage = 'general', name }) {
  return prisma.user.create({
    data: {
      name: name || `${role} ${STAMP}`,
      phone: phone(Math.floor(Math.random() * 90) + 10),
      role,
      adminLevel: level,
      adminSubjectId: subjectId,
      grade: role === 'student' ? grade : null,
      stage: role === 'student' ? stage : null,
      passwordHash: 'x',
      emailVerified: true,
      verifyMethod: 'admin',
      isActive: true,
    },
  });
}

async function cookieFor(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.session.create({
    data: { token: crypto.createHash('sha256').update(token).digest('hex'), userId, expiresAt: new Date(Date.now() + 3600 * 1000) },
  });
  return `naser_session=${token}`;
}

const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: 'manual' });

(async () => {
  try {
    // ── بيانات: مادتين، كورس لكل مادة، وحصة في كل كورس
    const subA = await prisma.subject.create({ data: { slug: `ma-${STAMP}`, name: `مادة أ ${STAMP}`, nameEn: 'A', sortOrder: 91 } });
    const subB = await prisma.subject.create({ data: { slug: `mb-${STAMP}`, name: `مادة ب ${STAMP}`, nameEn: 'B', sortOrder: 92 } });
    const tA = await prisma.teacher.create({ data: { subjectId: subA.id, name: `مدرس أ ${STAMP}`, title: 'مدرس' } });
    const tB = await prisma.teacher.create({ data: { subjectId: subB.id, name: `مدرس ب ${STAMP}`, title: 'مدرس' } });
    const courseA = await prisma.course.create({ data: { subjectId: subA.id, teacherId: tA.id, title: `كورس أ ${STAMP}`, grade: '1', stage: 'general', isPublished: true } });
    const courseB = await prisma.course.create({ data: { subjectId: subB.id, teacherId: tB.id, title: `كورس ب ${STAMP}`, grade: '1', stage: 'general', isPublished: true } });
    const lessonA = await prisma.lesson.create({ data: { courseId: courseA.id, title: `حصة أ ${STAMP}`, isFree: false } });
    const lessonB = await prisma.lesson.create({ data: { courseId: courseB.id, title: `حصة ب ${STAMP}`, isFree: false } });
    const examB = await prisma.exam.create({ data: { courseId: courseB.id, title: `امتحان ب ${STAMP}`, isPublished: true } });

    const superAdmin = await makeUser({ role: 'admin', level: 'super', name: `سوبر ${STAMP}` });
    const subjectAdmin = await makeUser({ role: 'admin', level: 'subject', subjectId: subA.id, name: `أدمن أ ${STAMP}` });
    const noScopeAdmin = await makeUser({ role: 'admin', level: null, name: `أدمن بلا نطاق ${STAMP}` });

    const studentA = await makeUser({ name: `طالب أ ${STAMP}`, grade: '1', stage: 'general' });
    const studentAzhar = await makeUser({ name: `طالب أزهر ${STAMP}`, grade: '1', stage: 'azhar' });
    const parent = await makeUser({ role: 'parent', name: `ولي أمر ${STAMP}` });

    // الطالب أ عنده اشتراك في مادة أ؛ الطالب الأزهر عنده اشتراك في نفس المادة (مرحلة تانية)
    await prisma.enrollment.create({ data: { userId: studentA.id, courseId: courseA.id, source: 'admin' } });
    const azharCourse = await prisma.course.create({ data: { subjectId: subA.id, teacherId: tA.id, title: `كورس أزهر ${STAMP}`, grade: '1', stage: 'azhar', isPublished: true } });
    const azharLesson = await prisma.lesson.create({ data: { courseId: azharCourse.id, title: `حصة أزهر ${STAMP}`, isFree: false } });
    await prisma.enrollment.create({ data: { userId: studentAzhar.id, courseId: azharCourse.id, source: 'admin' } });

    // طالب مادة تانية خالص (مش من مادة أدمن أ)
    const studentB = await makeUser({ name: `طالب ب ${STAMP}`, grade: '1', stage: 'general' });
    await prisma.enrollment.create({ data: { userId: studentB.id, courseId: courseB.id, source: 'admin' } });

    // ── ١) قواعد النطاق نفسها
    check('السوبر أدمن نطاقه super', access.adminScope(superAdmin)?.level === 'super');
    check('أدمن المادة نطاقه مادته', access.adminScope(subjectAdmin)?.subjectId === subA.id);
    check('أدمن بلا مستوى مالوش نطاق (مش fail-open)', access.adminScope(noScopeAdmin) === null);
    check('أدمن المادة يقدر يدير مادته', access.canManageSubject(subjectAdmin, subA.id) === true);
    check('أدمن المادة مايقدرش يدير مادة تانية', access.canManageSubject(subjectAdmin, subB.id) === false);
    check('أدمن المادة مايقدرش يدير كورس مادة تانية', (await access.canManageCourse(subjectAdmin, courseB.id)) === false);
    check('أدمن المادة مايقدرش يدير طالب مادة تانية', (await access.canManageStudent(subjectAdmin, studentB.id)) === false);
    check('أدمن المادة يقدر يدير طالب مادته', (await access.canManageStudent(subjectAdmin, studentA.id)) === true);
    check('السوبر أدمن يقدر يدير أي مادة', (await access.canManageCourse(superAdmin, courseB.id)) === true);

    // ── ٢) الطالب ومحتوى مرحلة تانية
    const sameStage = await access.lessonAccess(studentA, lessonA.id);
    check('الطالب بيفتح محتوى مرحلته', sameStage.allowed === true, JSON.stringify(sameStage));
    const otherStage = await access.lessonAccess(studentA, lessonB.id);
    check('الطالب ممنوع من محتوى مادة تانية', otherStage.allowed === false, JSON.stringify(otherStage));
    const azharOnly = await access.lessonAccess(studentA, azharLesson.id);
    check('طالب عام ممنوع من حصة أزهر', azharOnly.allowed === false && azharOnly.reason === 'grade', JSON.stringify(azharOnly));

    // ── ٣) ولي الأمر
    check('ولي الأمر ممنوع من محتوى الكورس', (await access.courseAccess(parent, courseA.id)).allowed === false);
    check('ولي الأمر ممنوع من الحصة', (await access.lessonAccess(parent, lessonA.id)).allowed === false);

    // ── ٤) المسارات الحساسة عبر HTTP
    const guest = null;
    check('زائر على تصدير الطلاب = 403', (await get('/api/admin/students', guest)).status === 403);
    check('زائر على تقرير المحفظة = 403', (await get('/api/admin/wallet-report', guest)).status === 403);
    check('زائر على نتائج الامتحانات = 403', (await get(`/api/admin/exam-results?examId=${examB.id}`, guest)).status === 403);

    const studentCookie = await cookieFor(studentA.id);
    check('طالب على تصدير الطلاب = 403', (await get('/api/admin/students', studentCookie)).status === 403);
    check('طالب على تقرير المحفظة = 403', (await get('/api/admin/wallet-report', studentCookie)).status === 403);

    const parentCookie = await cookieFor(parent.id);
    check('ولي أمر على تصدير الطلاب = 403', (await get('/api/admin/students', parentCookie)).status === 403);
    check('ولي أمر على تقرير المحفظة = 403', (await get('/api/admin/wallet-report', parentCookie)).status === 403);

    const subjectCookie = await cookieFor(subjectAdmin.id);
    const subjectStudents = await get('/api/admin/students', subjectCookie);
    const subjectCsv = subjectStudents.status === 200 ? await subjectStudents.text() : '';
    check('أدمن المادة بيصدّر طلاب مادته بس', subjectStudents.status === 200 && subjectCsv.includes(studentA.phone) && !subjectCsv.includes(studentB.phone), `status=${subjectStudents.status}`);
    const otherExam = await get(`/api/admin/exam-results?examId=${examB.id}`, subjectCookie);
    check('أدمن المادة ممنوع من نتائج امتحان مادة تانية', otherExam.status === 403, `status=${otherExam.status}`);
    check('أدمن المادة ممنوع من تقرير المحفظة', (await get('/api/admin/wallet-report', subjectCookie)).status === 403);

    const superCookie = await cookieFor(superAdmin.id);
    check('السوبر أدمن بيصدّر الطلاب', (await get('/api/admin/students', superCookie)).status === 200);
    check('السوبر أدمن بيفتح تقرير المحفظة', (await get('/api/admin/wallet-report', superCookie)).status === 200);
    check('السوبر أدمن بيفتح نتائج أي امتحان', (await get(`/api/admin/exam-results?examId=${examB.id}`, superCookie)).status === 200);

    // ── ٥) أدمن بلا نطاق على المسارات
    const noScopeCookie = await cookieFor(noScopeAdmin.id);
    check('أدمن بلا نطاق ممنوع من تصدير الطلاب', (await get('/api/admin/students', noScopeCookie)).status === 403);

    // ── ٦) صفحات الأدمن للزائر بتتحول للدخول مش محتوى
    const anonAdmin = await get('/admin/students', guest);
    check('زائر على صفحة أدمن بيتحول', [302, 303, 307].includes(anonAdmin.status), `status=${anonAdmin.status}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
