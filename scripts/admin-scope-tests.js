'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * نطاق الأدمن: أدمن كامل (super) وأدمن مادة (subject).
 * - أدمن مادة مايفتحش كورس مادة تانية ولا صفحات الأدمن الكامل
 * - أدمن مادة مايقدرش يرقّي حد
 * - الأدمن الكامل بيرقّي للنطاقين
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3113';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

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

async function makeAdmin(level, subjectId, phone, name) {
  return prisma.user.create({
    data: {
      name,
      phone,
      role: 'admin',
      adminLevel: level,
      adminSubjectId: level === 'subject' ? subjectId : null,
      passwordHash: await bcrypt.hash('admin12345', 10),
      mustChangePassword: false,
      isActive: true,
    },
  });
}

(async () => {
  const created = { users: [], subjects: [], courses: [] };
  let browser = null;
  try {
    const [subjectA, subjectB] = await Promise.all([
      prisma.subject.create({ data: { name: `مادة أ ${STAMP}`, slug: `subj-a-${STAMP}`, isPublished: true } }),
      prisma.subject.create({ data: { name: `مادة ب ${STAMP}`, slug: `subj-b-${STAMP}`, isPublished: true } }),
    ]);
    created.subjects.push(subjectA.id, subjectB.id);

    const courseA = await prisma.course.create({ data: { title: `كورس أ ${STAMP}`, subjectId: subjectA.id, grade: '2', stage: 'general', isPublished: true } });
    const courseB = await prisma.course.create({ data: { title: `كورس ب ${STAMP}`, subjectId: subjectB.id, grade: '2', stage: 'general', isPublished: true } });
    created.courses.push(courseA.id, courseB.id);

    const subjectAdmin = await makeAdmin('subject', subjectA.id, `01011${STAMP}`, `أدمن مادة أ ${STAMP}`);
    created.users.push(subjectAdmin.id);

    browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    // ── ١) أدمن المادة: كورس مادته يفتح، وكورس مادة تانية 404 من السيرفر
    await login(page, `01011${STAMP}`, 'admin12345');
    await page.goto(`${BASE}/admin/courses`, { waitUntil: 'networkidle2' });
    const ownList = await page.evaluate(() => document.body.innerText);
    check('أدمن المادة بيشوف كورس مادته', ownList.includes(courseA.title), ownList.slice(0, 150));
    check('أدمن المادة مابيشوفش كورس مادة تانية في القايمة', !ownList.includes(courseB.title));

    await page.goto(`${BASE}/admin/courses/${courseA.id}`, { waitUntil: 'networkidle2' });
    check('أدمن المادة بيفتح صفحة كورس مادته', page.url().includes(`/admin/courses/${courseA.id}`), page.url());

    await page.goto(`${BASE}/admin/courses/${courseB.id}`, { waitUntil: 'networkidle2' });
    const otherBody = await page.evaluate(() => document.body.innerText);
    check(
      'أدمن المادة مابيفتحش كورس مادة تانية (404 من السيرفر)',
      !otherBody.includes(courseB.title) || /404|مش موجود/.test(otherBody),
      `url=${page.url()}`
    );

    // طالب من مادة تانية: صفحته 404 لأدمن المادة
    const outsider = await prisma.user.create({
      data: {
        name: `طالب مادة ب ${STAMP}`,
        phone: `01021${STAMP}`,
        passwordHash: await bcrypt.hash('student12345', 10),
        role: 'student',
        grade: '2',
        stage: 'general',
        parentCode: `PB${STAMP}`,
      },
    });
    created.users.push(outsider.id);
    await prisma.enrollment.create({ data: { userId: outsider.id, courseId: courseB.id } });

    await page.goto(`${BASE}/admin/students/${outsider.id}`, { waitUntil: 'networkidle2' });
    const outsiderBody = await page.evaluate(() => document.body.innerText);
    check(
      'أدمن المادة مابيفتحش صفحة طالب من مادة تانية',
      !outsiderBody.includes(outsider.name) || /404|مش موجود/.test(outsiderBody),
      `url=${page.url()}`
    );

    // ── ٢) أدمن المادة مابيوصلش صفحات الأدمن الكامل
    await page.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle2' });
    check('أدمن المادة مابيوصلش صفحة حسابات الإدارة', !page.url().endsWith('/admin/admins'), page.url());

    await page.goto(`${BASE}/admin/settings`, { waitUntil: 'networkidle2' });
    check('أدمن المادة مابيوصلش الإعدادات', !page.url().endsWith('/admin/settings'), page.url());

    await page.goto(`${BASE}/admin/subjects`, { waitUntil: 'networkidle2' });
    check('أدمن المادة مابيوصلش إدارة المواد', !page.url().endsWith('/admin/subjects'), page.url());

    // ── ٣) أدمن المادة مايقدرش يرقّي حد (ولا هو بيوصل للفورم أصلاً)
    await page.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle2' });
    const promoteFormExists = await page.evaluate(() => Boolean(document.querySelector('form input[name="adminLevel"]')));
    check('فورم الترقية مش موجود لأدمن المادة', !promoteFormExists);

    // ── ٤) الأدمن الكامل: بيرقّي أدمن مادة وأدمن كامل
    await login(page, process.env.E2E_ADMIN_PHONE || '01000000001', process.env.E2E_ADMIN_PASSWORD || 'admin12345');
    await page.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle2' });
    check('الأدمن الكامل بيفتح حسابات الإدارة', page.url().endsWith('/admin/admins'), page.url());

    const phoneSubject = `01012${STAMP}`;
    const phoneSuper = `01013${STAMP}`;
    created.users.push(phoneSubject, phoneSuper);

    // ترقية أدمن مادة من الفورم نفسه
    await page.evaluate(({ phone, subjectId }) => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('[name="adminLevel"]'));
      form.querySelector('input[name="name"]').value = 'أدمن مادة جديد';
      form.querySelector('input[name="phone"]').value = phone;
      form.querySelector('input[name="password"]').value = 'admin12345';
      form.querySelector('select[name="adminLevel"]').value = 'subject';
      form.querySelector('select[name="adminSubjectId"]').value = subjectId;
      form.querySelector('button[type="submit"]').click();
    }, { phone: phoneSubject, subjectId: subjectB.id });
    await s(2500);

    const madeSubjectAdmin = await prisma.user.findUnique({ where: { phone: phoneSubject }, select: { adminLevel: true, adminSubjectId: true, role: true } });
    check('الأدمن الكامل رقّى أدمن مادة بالمادة الصح', Boolean(madeSubjectAdmin) && madeSubjectAdmin.adminLevel === 'subject' && madeSubjectAdmin.adminSubjectId === subjectB.id, JSON.stringify(madeSubjectAdmin));

    // ترقية أدمن كامل
    await page.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle2' });
    await page.evaluate(({ phone }) => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('[name="adminLevel"]'));
      form.querySelector('input[name="name"]').value = 'أدمن كامل جديد';
      form.querySelector('input[name="phone"]').value = phone;
      form.querySelector('input[name="password"]').value = 'admin12345';
      form.querySelector('select[name="adminLevel"]').value = 'super';
      form.querySelector('button[type="submit"]').click();
    }, { phone: phoneSuper });
    await s(2500);

    const madeSuper = await prisma.user.findUnique({ where: { phone: phoneSuper }, select: { adminLevel: true, adminSubjectId: true } });
    check('الأدمن الكامل رقّى أدمن كامل', Boolean(madeSuper) && madeSuper.adminLevel === 'super' && !madeSuper.adminSubjectId, JSON.stringify(madeSuper));

    // ── ٥) الأدمن الكامل الجديد بيدخل ويشوف كل المواد
    await login(page, phoneSuper, 'admin12345');
    await page.goto(`${BASE}/admin/courses`, { waitUntil: 'networkidle2' });
    const superList = await page.evaluate(() => document.body.innerText);
    check('الأدمن الكامل بيشوف كورسات كل المواد', superList.includes(courseA.title) && superList.includes(courseB.title));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    const phones = created.users.filter((id) => String(id).startsWith('01'));
    const ids = created.users.filter((id) => !String(id).startsWith('01'));
    if (phones.length) await prisma.user.deleteMany({ where: { phone: { in: phones } } }).catch(() => {});
    if (ids.length) await prisma.user.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    if (created.courses.length) await prisma.course.deleteMany({ where: { id: { in: created.courses } } }).catch(() => {});
    if (created.subjects.length) await prisma.subject.deleteMany({ where: { id: { in: created.subjects } } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
