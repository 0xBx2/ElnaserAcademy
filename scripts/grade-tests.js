'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات الصف الدراسي: الصف مطلوب في التسجيل، والطالب بيشوف دروس صفه بس
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); } };

async function login(page, phone, password) {
  // جلسة جديدة: بنمسح الكوكيز الأول عشان الدخول بحساب تاني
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
  const course = await prisma.course.findFirst({ where: { isPublished: true, grade: { not: null } }, select: { id: true, title: true, grade: true } });
  if (!course) throw new Error('مفيش درس منشور بصف — شغّل seed --demo');

  const otherGrade = course.grade === '1' ? '3' : '1';
  const stamp = String(Date.now()).slice(-7);
  const phoneSame = `0109${stamp}`;
  const phoneOther = `0119${stamp}`;
  const hash = await bcrypt.hash('student12345', 10);
  const mk = (phone, grade) =>
    prisma.user.create({
      data: { name: `طالب صف ${grade}`, phone, passwordHash: hash, role: 'student', grade, parentCode: `PG${phone.slice(-6)}${grade}` },
    });

  // الكتالوج بقى بيعرض مواد الطالب المشترك فيها بس — فبنشترك للطالب في مادة الدرس
  const subscribeTo = async (user, courseId) => {
    const row = await prisma.course.findUnique({ where: { id: courseId }, select: { subjectId: true } });
    if (!row?.subjectId) return;
    await prisma.subjectSubscription.create({
      data: { userId: user.id, subjectId: row.subjectId, plan: 'subject', status: 'approved', stage: user.stage || null, grade: user.grade || null },
    });
  };

  const same = await mk(phoneSame, course.grade);
  const other = await mk(phoneOther, otherGrade);
  await subscribeTo(same, course.id);
  await subscribeTo(other, course.id);

  const stageCourses = [];
  const stageUsers = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await login(page, phoneSame, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const sameBody = await page.evaluate(() => document.body.innerText);
    check('طالب الصف بيلاقي دروس صفه', sameBody.includes(course.title));
    const sameChips = await page.evaluate((other) => Boolean(document.querySelector(`a[href*="grade=${other}"]`)), otherGrade);
    check('طالب الصف مش عنده لينك لصف تاني', !sameChips);
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    check('طالب الصف بيفتح صفحة الدرس', page.url().includes(`/courses/${course.id}`), page.url());

    await login(page, phoneOther, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const otherBody = await page.evaluate(() => document.body.innerText);
    check('طالب صف تاني ميشوفش الدرس في القايمة', !otherBody.includes(course.title));
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    const blockedBody = await page.evaluate(() => document.body.innerText);
    const blocked = /404|مش موجود|مش لاقي/.test(blockedBody) || !blockedBody.includes(course.title);
    check('طالب صف تاني ميقدرش يفتح الدرس', blocked, page.url());


    // ── المرحلة: أزهر مقابل عام، نفس الصف
    const anySubject = await prisma.subject.findFirst({ where: { isPublished: true }, select: { id: true } });
    const courseGeneral = await prisma.course.create({
      data: { title: `كورس عام ${stamp}`, grade: '2', stage: 'general', isPublished: true, subjectId: anySubject?.id || null },
    });
    const courseAzhar = await prisma.course.create({
      data: { title: `كورس أزهر ${stamp}`, grade: '2', stage: 'azhar', isPublished: true, subjectId: anySubject?.id || null },
    });
    stageCourses.push(courseGeneral.id, courseAzhar.id);

    const azharStudent = await prisma.user.create({
      data: { name: 'طالب أزهر', phone: `0129${stamp}`, passwordHash: hash, role: 'student', grade: '2', stage: 'azhar', parentCode: `PAZ${stamp}` },
    });
    const generalStudent = await prisma.user.create({
      data: { name: 'طالب عام', phone: `0139${stamp}`, passwordHash: hash, role: 'student', grade: '2', stage: 'general', parentCode: `PGN${stamp}` },
    });
    stageUsers.push(azharStudent.id, generalStudent.id);
    // كل طالب مشترك في مادة كورس مرحلته، عشان الكتالوج يبقى فيه اللي بيشوفه
    await subscribeTo(azharStudent, courseAzhar.id);
    await subscribeTo(generalStudent, courseGeneral.id);

    await login(page, `0129${stamp}`, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const azharBody = await page.evaluate(() => document.body.innerText);
    check('طالب أزهر بيشوف كورس الأزهر', azharBody.includes(courseAzhar.title), azharBody.slice(0, 120));
    check('طالب أزهر مابيشوفش كورس العام', !azharBody.includes(courseGeneral.title));
    await page.goto(`${BASE}/courses/${courseGeneral.id}`, { waitUntil: 'networkidle2' });
    const azharOnGeneral = await page.evaluate(() => document.body.innerText);
    check('طالب أزهر مابيفتحش كورس العام بالرابط', !azharOnGeneral.includes(courseGeneral.title) || /404|مش موجود/.test(azharOnGeneral));

    await login(page, `0139${stamp}`, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const generalBody = await page.evaluate(() => document.body.innerText);
    check('طالب عام بيشوف كورس العام', generalBody.includes(courseGeneral.title));
    check('طالب عام مابيشوفش كورس الأزهر', !generalBody.includes(courseAzhar.title));
    await page.goto(`${BASE}/courses/${courseAzhar.id}`, { waitUntil: 'networkidle2' });
    const generalOnAzhar = await page.evaluate(() => document.body.innerText);
    check('طالب عام مابيفتحش كورس الأزهر بالرابط', !generalOnAzhar.includes(courseAzhar.title) || /404|مش موجود/.test(generalOnAzhar));

    // الزائر: مفيش بوابة على صفحة الدروس نفسها، بس المحتوى المقفول مش بيتفتح
    const guestClient = await page.createCDPSession();
    await guestClient.send('Network.clearBrowserCookies');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const guestBody = await page.evaluate(() => document.body.innerText);
    check('الزائر بيشوف الكورسات المنشورة', guestBody.includes(courseGeneral.title) && guestBody.includes(courseAzhar.title));

    // الأدمن بيشوف كل الصفوف
    await login(page, process.env.E2E_ADMIN_PHONE || '01000000001', process.env.E2E_ADMIN_PASSWORD || 'admin12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const adminBody = await page.evaluate(() => document.body.innerText);
    check(
      'الأستاذ بيشوف كل الدروس',
      adminBody.includes(course.title) && adminBody.includes('كل الدروس'),
      `url=${page.url()} | ${adminBody.slice(0, 80).replace(/\n/g, ' ')}`
    );
  } finally {
    await browser.close();
    await prisma.user.deleteMany({ where: { id: { in: [same.id, other.id, ...stageUsers] } } });
    await prisma.course.deleteMany({ where: { id: { in: stageCourses } } });
    await prisma.$disconnect();
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
