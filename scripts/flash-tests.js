'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار آلية الرسائل المشتركة (lib/flash.js):
 * الإجراء بيسجّل الرسالة في كوكي قصير العمر، والصفحة اللي بعد التحويل بترندرها
 * من غير ما تعتمد على إن الكلاينت هيمشي على الـ?ok. الاختبار بيتأكد من:
 * ظهور رسالة النجاح، وظهور رسالة الخطأ، وإن الرابط لسه فيه ?ok،
 * وإن الرسالة بتختفي بعد مدة الصلاحية.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3113';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const bodyText = (page) => page.evaluate(() => document.body.innerText);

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

/** بيعيّن كلمة سر من فورم الطالب في صفحة الطلاب، ويرجّع نص الصفحة اللي بعد التحويل. */
async function resetStudentPassword(page, studentId, password, expect) {
  await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
  await s(900);
  const submitted = await page.evaluate(({ id, value }) => {
    const form = [...document.querySelectorAll('form')]
      .find((node) => node.querySelector(`input[name="id"][value="${id}"]`) && node.querySelector('input[name="password"]'));
    if (!form) return false;
    form.querySelector('input[name="password"]').value = value;
    form.querySelector('button[type="submit"]').click();
    return true;
  }, { id: studentId, value: password });
  if (!submitted) return { text: '', url: page.url(), submitted };
  let text = '';
  for (let i = 0; i < 20; i += 1) {
    await s(300);
    text = await bodyText(page);
    if (expect.test(text)) break;
  }
  return { text, url: page.url(), submitted };
}

(async () => {
  const adminPhone = `0156${STAMP}0`.slice(0, 11);
  const adminPass = `admin-flash-${STAMP}`;
  let admin = null;
  let student = null;
  let browser = null;

  try {
    admin = await prisma.user.create({
      data: {
        name: `أدمن الرسائل ${STAMP}`,
        phone: adminPhone,
        role: 'admin', adminLevel: 'super',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    student = await createTestStudent(prisma, {});

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    const url = await login(page, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(url), url);

    // ── رسالة النجاح
    const ok = await resetStudentPassword(page, student.id, `flash-pass-${STAMP}`, /تم تغيير كلمة السر/);
    check('رسالة النجاح وصلت للصفحة', /تم تغيير كلمة السر/.test(ok.text), ok.text.replace(/\s+/g, ' ').slice(0, 200));
    check('الرابط لسه فيه ?ok', /[?&]ok=/.test(ok.url), ok.url);
    const saved = await prisma.user.findUnique({ where: { id: student.id }, select: { passwordHash: true } });
    check('كلمة السر اتغيرت فعلاً', Boolean(saved) && bcrypt.compareSync(`flash-pass-${STAMP}`, saved.passwordHash));


    // ── رسالة الخطأ (بعد رسالة النجاح، عشان نختبر إن الكوكي بيتكتب فوق القديم)
    const bad = await resetStudentPassword(page, student.id, 'قصير', /كلمة السر لازم 8 حروف على الأقل/);
    check('فورم تعيين كلمة السر موجود', bad.submitted);
    check('رسالة الخطأ وصلت للصفحة', /كلمة السر لازم 8 حروف على الأقل/.test(bad.text), bad.text.replace(/\s+/g, ' ').slice(0, 200));

    // ── الرسالة مش بتفضل معروضة للأبد
    await s(16000);
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    await s(600);
    const later = await bodyText(page);
    check('الرسالة اختفت بعد مدة الصلاحية', !/تم تغيير كلمة السر/.test(later), later.replace(/\s+/g, ' ').slice(0, 200));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    if (admin) await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
