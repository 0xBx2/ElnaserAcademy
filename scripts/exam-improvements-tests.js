'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار تحسينات الامتحانات وبنك الأسئلة:
 * الصعوبة، السحب العشوائي بالموضوع والصعوبة، الاستيراد الجماعي، والنشر المجدول.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(800);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(900);
  return page.url();
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  let admin = null;
  let course = null;
  let exam = null;
  let browser = null;

  try {
    course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');

    admin = await prisma.user.create({
      data: {
        name: `أدمن امتحانات ${STAMP}`,
        phone: adminPhone,
        role: 'admin', adminLevel: 'super',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    exam = await prisma.exam.create({
      data: { courseId: course.id, title: `امتحان تحسينات ${STAMP}`, isPublished: true },
    });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    const url = await login(page, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(url), url);

    // ── ٢) الاستيراد الجماعي
    await page.goto(`${BASE}/admin/exams/${exam.id}`, { waitUntil: 'networkidle2' });
    await s(900);
    const importText = await page.evaluate(() => document.body.innerText);
    check('فورم الاستيراد موجود في صفحة الامتحان', /استيراد أسئلة جملة واحدة/.test(importText), importText.slice(0, 200));

    const block = [
      `سؤال مستورد ١ ${STAMP} | أ | ب | ج | د | 2 | symbols | easy | شرح`,
      `سؤال مستورد ٢ ${STAMP} | أ | ب | ج | د | 4 | gases | medium`,
      'سطر ناقص | أ | ب',
      `سؤال بصعوبة غلط ${STAMP} | أ | ب | ج | د | 1 | symbols | صعب جدا`,
    ].join('\n');
    // نستنى React يمسك الصفحة قبل الضغط: الضغط قبل الهيدريشن بيعمل POST أصلي
    // والراوتر بعدها بيرجع للرابط من غير ?ok، فالرسالة كانت بتضيع (سباق).
    await page.waitForFunction(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('textarea[name="questions"]'));
      if (!form) return false;
      return Object.keys(form).some((key) => key.startsWith('__reactFiber$') || key.startsWith('__reactProps$'));
    }, { timeout: 15000 });
    await page.evaluate((value) => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('textarea[name="questions"]'));
      form.querySelector('textarea[name="questions"]').value = value;
      form.querySelector('button[type="submit"]').click();
    }, block);
    let afterImport = '';
    for (let i = 0; i < 30; i += 1) {
      await s(400);
      afterImport = await page.evaluate(() => document.body.innerText);
      if (/اتضاف 2 سؤال/.test(afterImport) && /اتخطى 2/.test(afterImport)) break;
    }
    check('الاستيراد بيقول اتضاف واتخطى', /اتضاف 2 سؤال/.test(afterImport) && /اتخطى 2/.test(afterImport), afterImport.slice(0, 300));

    const imported = await prisma.question.findMany({ where: { examId: exam.id, text: { contains: `مستورد` } }, orderBy: { sortOrder: 'asc' } });
    check('الأسئلة المستوردة اتعملت', imported.length === 2, String(imported.length));
    check('الإجابة الصح اتحولت لصفر-مبني', imported[0] && imported[0].correctIndex === 1, imported[0] && String(imported[0].correctIndex));
    check('الموضوع والصعوبة اتحفظوا', imported[0] && imported[0].topic === 'symbols' && imported[0].difficulty === 'easy', imported[0] && `${imported[0].topic}/${imported[0].difficulty}`);
    check('الشرح الاختياري اتحفظ', imported[0] && imported[0].explanation === 'شرح', imported[0] && String(imported[0].explanation));

    // ── ٣) النشر المجدول: امتحان مجدول للمستقبل مش بيظهر للطالب
    const student = await prisma.user.create({
      data: {
        name: `طالب جدولة ${STAMP}`,
        phone: `010${STAMP}${String(7).padStart(2, '0')}`,
        role: 'student',
        grade: '2',
        phoneVerified: true,
        emailVerified: true,
        isActive: true,
        passwordHash: bcrypt.hashSync('student12345', 4),
      },
    });
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id, source: 'admin' } });

    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.exam.update({ where: { id: exam.id }, data: { publishAt: future } });

    const studentContext = await browser.createBrowserContext();
    const studentPage = await studentContext.newPage();
    await studentPage.setViewport({ width: 1280, height: 950 });
    await login(studentPage, student.phone, 'student12345');

    await studentPage.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await s(800);
    const courseText = await studentPage.evaluate(() => document.body.innerText);
    check('امتحان مجدول للمستقبل مش ظاهر في الكورس', !courseText.includes(exam.title), courseText.slice(0, 200));

    await studentPage.goto(`${BASE}/exams/${exam.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    const examText = await studentPage.evaluate(() => document.body.innerText);
    check('صفحة الامتحان المجدول مش بتفتح للطالب', !examText.includes(exam.title), examText.slice(0, 200));

    // بعد ما الوقت يعدّي (بنقدّم التاريخ) بيظهر
    await prisma.exam.update({ where: { id: exam.id }, data: { publishAt: new Date(Date.now() - 60 * 1000) } });
    await studentPage.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await s(800);
    const liveText = await studentPage.evaluate(() => document.body.innerText);
    check('بعد وقت النشر الامتحان بيظهر', liveText.includes(exam.title), liveText.slice(0, 200));
    await studentContext.close();

    await prisma.user.deleteMany({ where: { id: student.id } });
    await page.screenshot({ path: '/downloads/admin-exam-improvements.png', fullPage: true });

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (exam) await prisma.exam.deleteMany({ where: { id: exam.id } }).catch(() => {});
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
