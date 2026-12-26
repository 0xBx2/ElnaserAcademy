'use strict';

/**
 * تهيئة أول مرة:
 *   node prisma/seed.js           → بينشئ حساب الأستاذ (أدمن) ويظبط الإعدادات الابتدائية
 *   node prisma/seed.js --demo    → وكمان محتوى تجريبي (كورس + درس + امتحان) للمعاينة
 *
 * الباسورد: من ADMIN_PASSWORD، أو بيتولّد عشوائيًا ويُطبع مرة واحدة هنا.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

// نفس تجهيز start.js: مسارات مطلقة جوه مجلد التشغيل حتى لو .env فيه مسار نسبي
const storage = require('../scripts/env-paths.js').prepareStorage(path.resolve(__dirname, '..'));

const prisma = new PrismaClient();
const DEMO = process.argv.includes('--demo');
// --reset-password: يعيد ضبط باسورد الأدمن الموجود من ADMIN_PASSWORD (افتراضيًا مش بيلمسه)
const RESET_PASSWORD = process.argv.includes('--reset-password');

function normalizePhone(value) {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d;
}

async function main() {
  // مجلد قاعدة البيانات ومجلد الرفع: prepareStorage فوق عملهم بالفعل، والتحقق هنا للتأكيد
  for (const dir of [path.dirname(storage.dbFile), storage.uploadDir]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  const phone = normalizePhone(process.env.ADMIN_PHONE || '');
  if (!phone) {
    console.error('[seed] ADMIN_PHONE is not set. Set it to the teacher phone number to create the admin account.');
    process.exit(1);
  }

  const password = String(process.env.ADMIN_PASSWORD || '').trim() || crypto.randomBytes(6).toString('base64url');
  const generated = !String(process.env.ADMIN_PASSWORD || '').trim();

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(process.env.ADMIN_EMAIL ? [{ email: process.env.ADMIN_EMAIL }] : [])] },
  });

  // آمن على كل تشغيل: لو الحساب موجود وأدمن بالفعل، مش بنلمس الباسورد
  // إلا لو اتبعت --reset-password صريح.
  const changePassword = !existing || RESET_PASSWORD || existing.role !== 'admin';

  const admin = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: 'admin',
          adminLevel: 'super',
          isActive: true,
          name: process.env.ADMIN_NAME || existing.name,
          ...(changePassword ? { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } : {}),
        },
      })
    : await prisma.user.create({
        data: {
          name: process.env.ADMIN_NAME || 'أكاديمية الناصر التعليمية',
          phone,
          email: process.env.ADMIN_EMAIL || null,
          role: 'admin',
          adminLevel: 'super',
          passwordHash: await bcrypt.hash(password, 10),
          mustChangePassword: true,
        },
      });

  // إعدادات ابتدائية من .env (لو مش متظبطة في القاعدة)
  const initial = {
    whatsapp: normalizePhone(process.env.SUPPORT_WHATSAPP || ''),
    vodafoneCash: normalizePhone(process.env.VODAFONE_CASH_NUMBER || ''),
    instapay: String(process.env.INSTAPAY_HANDLE || '').trim(),
  };

  for (const [key, value] of Object.entries(initial)) {
    if (!value) continue;
    const found = await prisma.setting.findUnique({ where: { key } });
    if (!found) await prisma.setting.create({ data: { key, value } });
  }

  console.log('');
  console.log(`  [seed] admin account: ${admin.phone} (${existing ? 'existing user promoted/updated' : 'created now'})`);
  if (changePassword) {
    console.log('  [seed] ده باسورد مؤقت: أول دخول للوحة هيطلب منه يختار باسورد خاص بيه، وبعدها الباسورد ده مابيبقاش شغال.');
  }
  if (generated && changePassword) {
    console.log(`  [seed] generated password: ${password}`);
    console.log('  [seed] shown once - save it now, or set ADMIN_PASSWORD and rerun with --reset-password');
  } else if (changePassword) {
    console.log('  [seed] password: taken from ADMIN_PASSWORD');
  } else {
    console.log('  [seed] password: unchanged (account already an admin; use --reset-password to force)');
  }

  // المواد والمدرّسين: بنية ثابتة بتتعمل في كل تشغيل (upsert بالـ slug)،
  // مش محتوى تجريبي — المنصة كلها مبنية عليها.
  const SUBJECTS = [
    { slug: 'arabic', name: 'اللغة العربية', nameEn: 'Arabic', icon: '📖', color: 'violet', sortOrder: 0, teacher: { name: 'د. محمد ناصر', title: 'مدرّس اللغة العربية' } },
    { slug: 'math', name: 'الرياضيات', nameEn: 'Mathematics', icon: '📐', color: 'blue', sortOrder: 1, teacher: { name: 'أ. محمد فتحي', title: 'مدرّس الرياضيات' } },
    { slug: 'english', name: 'English Language', nameEn: 'English', icon: '🔤', color: 'cyan', sortOrder: 2, teacher: { name: 'د. عصام محسن', title: 'English Teacher' } },
    {
      slug: 'sharia',
      name: 'العلوم الشرعية',
      nameEn: 'Religious Studies',
      icon: '🕌',
      color: 'gold',
      sortOrder: 3,
      teachers: [
        { name: 'أ. محمود صالح', title: 'العلوم الشرعية' },
        { name: 'أ. مصطفى المغربي', title: 'العلوم الشرعية' },
      ],
    },
  ];

  const subjects = {};
  for (const row of SUBJECTS) {
    const subject = await prisma.subject.upsert({
      where: { slug: row.slug },
      update: { name: row.name, nameEn: row.nameEn, icon: row.icon, color: row.color, sortOrder: row.sortOrder },
      create: {
        slug: row.slug,
        name: row.name,
        nameEn: row.nameEn,
        icon: row.icon,
        color: row.color,
        sortOrder: row.sortOrder,
        isPublished: true,
      },
    });
    subjects[row.slug] = subject;

    // مدرّسو المادة: المادة ممكن يكون لها أكتر من مدرّس (العلوم الشرعية ليها اتنين)
    const wanted = row.teachers || (row.teacher ? [row.teacher] : []);
    const existing = await prisma.teacher.findMany({ where: { subjectId: subject.id }, select: { name: true } });
    const existingNames = new Set(existing.map((t) => t.name));
    for (const [index, teacher] of wanted.entries()) {
      if (existingNames.has(teacher.name)) continue;
      await prisma.teacher.create({
        data: { subjectId: subject.id, name: teacher.name, title: teacher.title, sortOrder: index },
      });
    }
  }
  console.log(`  [seed] subjects ready: ${Object.keys(subjects).length}`);

  if (DEMO) {
    const count = await prisma.course.count();
    if (count > 0) {
      console.log('  [seed] demo skipped: courses already exist');
    } else {
      const DEMO_COURSES = [
        { slug: 'arabic', title: 'اللغة العربية — الصف الثاني الثانوي', subtitle: 'نحو وبلاغة وأدب مع شرح مبني على الفهم.', price: 300 },
        { slug: 'math', title: 'الرياضيات — الصف الثاني الثانوي', subtitle: 'جبر وتفاضل وحساب مثلثات خطوة بخطوة.', price: 350 },
        { slug: 'english', title: 'اللغة الإنجليزية — الصف الثاني الثانوي', subtitle: 'قواعد ومفردات وقطع comprehension.', price: 300 },
        { slug: 'sharia', title: 'العلوم الشرعية — الصف الثاني الثانوي', subtitle: 'فقه وتفسير وحديث بأسلوب مبسط.', price: 250 },
      ];

      for (const [index, row] of DEMO_COURSES.entries()) {
        const subject = subjects[row.slug];
        const teacher = await prisma.teacher.findFirst({ where: { subjectId: subject.id }, orderBy: { sortOrder: 'asc' } });
        const course = await prisma.course.create({
          data: {
            subjectId: subject.id,
            teacherId: teacher ? teacher.id : null,
            title: row.title,
            stage: 'general',
            grade: '2',
            subtitle: row.subtitle,
            description: 'كورس تجريبي للمعاينة: حصص، مذكرة، وامتحان.',
            price: row.price,
            isPublished: true,
            sortOrder: index,
          },
        });

        const lesson = await prisma.lesson.create({
          data: {
            courseId: course.id,
            title: 'الحصة الأولى (تجريبية)',
            summary: 'حصة مجانية للمعاينة قبل الاشتراك.',
            duration: 20,
            isFree: true,
            sortOrder: 0,
          },
        });

        const exam = await prisma.exam.create({
          data: {
            courseId: course.id,
            title: 'امتحان الحصة الأولى',
            description: 'امتحان تجريبي قصير.',
            durationMinutes: 15,
            passScore: 50,
            maxAttempts: 3,
            isPublished: true,
          },
        });

        await prisma.question.create({
          data: {
            examId: exam.id,
            text: 'سؤال تجريبي: اختار الإجابة الصح.',
            options: JSON.stringify(['اختيار ١', 'اختيار ٢', 'اختيار ٣', 'اختيار ٤']),
            correctIndex: 0,
            explanation: 'ده سؤال تجريبي، بيتشال من اللوحة.',
            points: 1,
            sortOrder: 0,
          },
        });

        await prisma.material.create({
          data: {
            courseId: course.id,
            lessonId: lesson.id,
            title: 'مذكرة الحصة الأولى',
            externalUrl: 'https://example.com/notes.pdf',
          },
        });
      }

      console.log('  [seed] demo created: 4 subjects, 5 teachers, 4 courses with a lesson, an exam and a note each');
    }
  }

  console.log('');
}

main()
  .catch((error) => {
    console.error('[seed] failed:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
