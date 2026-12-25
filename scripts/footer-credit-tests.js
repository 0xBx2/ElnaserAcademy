'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * توقيع «Dev By Haydra» لازم يظهر في فوتر كل صفحة — بما فيها لوحة التحكم وصفحات الدخول.
 * الاختبار بيفشل لو التوقيع اختفى من أي صفحة.
 */

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3114';
const CREDIT = 'Dev By Haydra';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

async function body(path, cookie) {
  const res = await fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
  const text = await res.text();
  return { status: res.status, text, location: res.headers.get('location') || '' };
}

(async () => {
  let adminId = null;
  let sessionToken = null;
  try {
    const admin = await prisma.user.create({
      data: {
        name: `أدمن فوتر ${String(Date.now()).slice(-5)}`,
        phone: `01077${String(Date.now()).slice(-6)}`,
        role: 'admin',
        adminLevel: 'super',
        passwordHash: await bcrypt.hash('admin12345', 10),
        mustChangePassword: false,
        isActive: true,
      },
    });
    adminId = admin.id;
    sessionToken = crypto.randomBytes(24).toString('hex');
    await prisma.session.create({ data: { token: hash(sessionToken), userId: admin.id, expiresAt: new Date(Date.now() + 3600e3) } });
    const cookie = `elshehab_session=${sessionToken}`;

    for (const path of ['/', '/login', '/signup', '/courses', '/search', '/about', '/contact', '/teachers']) {
      const page = await body(path, null);
      check(`التوقيع في ${path}`, page.text.includes(CREDIT), `status=${page.status}`);
    }

    const adminPage = await body('/admin', cookie);
    check('التوقيع في /admin', adminPage.text.includes(CREDIT), `status=${adminPage.status} loc=${adminPage.location}`);

    const adminCourses = await body('/admin/courses', cookie);
    check('التوقيع في /admin/courses', adminCourses.text.includes(CREDIT), `status=${adminCourses.status}`);

    // التوقيع نفسه متعرّف في مكان واحد: مكوّن الفوتر
    const footer = require('node:fs').readFileSync('components/SiteFooter.js', 'utf8');
    check('التوقيع موجود في مكوّن الفوتر المشترك', footer.includes(CREDIT));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message);
    process.exitCode = 1;
  } finally {
    if (adminId) {
      await prisma.session.deleteMany({ where: { userId: adminId } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: adminId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
})();
