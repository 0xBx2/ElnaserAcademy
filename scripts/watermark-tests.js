'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات: العلامة المائية + حد الفتحات + جهاز واحد في نفس الوقت
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${n}`); } else { fail += 1; console.log(`✘ ${n} ${extra}`); } };

async function login(page, phone, password) {
  const client = await page.createCDPSession();
  await client.send('Network.clearBrowserCookies');
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="identifier"]', phone);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20000 }),
    page.click(':is(.en-auth-card, .auth-card) form button[type="submit"]'),
  ]);
}

(async () => {
  const stamp = String(Date.now()).slice(-7);
  // حصة بفيديو: بيانات السيد مافيهاش حصص بفيديو، فالاختبار بيعمل حصته في كورس منشور
  let lesson = await prisma.lesson.findFirst({
    where: { course: { isPublished: true }, videoUrl: { not: null } },
    include: { course: { select: { id: true, grade: true, stage: true, price: true } } },
  });
  let createdLesson = null;
  if (!lesson) {
    const course = await prisma.course.findFirst({
      where: { isPublished: true },
      select: { id: true, grade: true, stage: true, price: true },
    });
    if (!course) throw new Error('مفيش كورس منشور');
    createdLesson = await prisma.lesson.create({
      data: {
        courseId: course.id,
        title: `حصة علامة مائية ${stamp}`,
        videoUrl: 'https://example.com/watermark-sample.mp4',
        maxOpens: 3,
        sortOrder: 900,
      },
    });
    lesson = { ...createdLesson, course };
  }
  const phone = `0159${stamp}`;
  const student = await prisma.user.create({
    data: {
      name: 'طالب علامة مائية',
      phone,
      passwordHash: await bcrypt.hash('student12345', 10),
      role: 'student',
      grade: lesson.course.grade || '2',
      stage: lesson.course.stage || null,
      // بوابة البريد: الحساب لازم يكون متأكد عشان المحتوى يفتح
      emailVerified: true,
      verifyMethod: 'admin',
      verifiedAt: new Date(),
      parentCode: `WM${phone.slice(-6)}`,
    },
  });
  // اشتراك مفتوح عشان يشوف الحصة
  await prisma.enrollment.create({ data: { userId: student.id, courseId: lesson.course.id, source: 'test' } }).catch(async () => {
    await prisma.enrollment.create({ data: { userId: student.id, courseId: lesson.course.id } });
  });

  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const url = `${BASE}/courses/${lesson.course.id}/lessons/${lesson.id}`;
  try {
    await login(page, phone, 'student12345');
    await page.goto(url, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 500));
    const hasMark = await page.$('.video-mark-text');
    check('العلامة المائية ظاهرة على الفيديو', Boolean(hasMark));
    const label = hasMark ? await page.$eval('.video-mark-text', (el) => el.textContent) : '';
    check('العلامة فيها اسم الطالب ورقمه', label.includes('طالب علامة مائية') && label.includes('0159'), label);

    let view = await prisma.lessonView.findUnique({ where: { userId_lessonId: { userId: student.id, lessonId: lesson.id } } });
    check('فتحة الفيديو اتسجلت', view?.opens === 1, String(view?.opens));

    // فتح لحد الحد الأقصى
    for (let i = 0; i < lesson.maxOpens + 1; i += 1) {
      await page.goto(url, { waitUntil: 'networkidle2' });
    }
    const blocked = await page.evaluate(() => document.body.innerText.includes('وصلت للحد الأقصى'));
    check('بعد الحد الأقصى الفيديو بيتقفل', blocked);
    view = await prisma.lessonView.findUnique({ where: { userId_lessonId: { userId: student.id, lessonId: lesson.id } } });
    check('الفتحات مبتزيدش بعد الحد', view?.opens === lesson.maxOpens, String(view?.opens));

    // جهاز تاني (متصفح منفصل): الدخول الجديد يبطل الجلسة القديمة
    const otherContext = await browser.createBrowserContext();
    const other = await otherContext.newPage();
    await login(other, phone, 'student12345');
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    check('الجهاز القديم اتبطل بعد الدخول من جهاز تاني', page.url().includes('/login'), page.url());
    await otherContext.close();
  } finally {
    await browser.close();
    await prisma.lessonView.deleteMany({ where: { userId: student.id } });
    await prisma.enrollment.deleteMany({ where: { userId: student.id } });
    await prisma.user.delete({ where: { id: student.id } }).catch(() => {});
    if (createdLesson) await prisma.lesson.delete({ where: { id: createdLesson.id } }).catch(() => {});
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
