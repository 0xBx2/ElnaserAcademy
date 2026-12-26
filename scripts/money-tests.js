'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبارات مسارات الفلوس — بتشتغل على نفس كود المنطق اللي الأكشنز بتستخدمه.
 *   node scripts/money-tests.js
 */

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { approveTopupTx, balanceOf, purchaseLessonTx, refundPurchaseTx } = require('../lib/wallet-core');

require('dotenv').config();

// اختبارات الفلوس بتحمّل lib/wallet-core.js وهو ESM؛
// Node 22+ بيكتشف الـ ESM تلقائيًا ويسمح بـ require له. على نسخة أقدم بتفشل، فبنقولها بوضوح.
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 22) {
  console.error('[tests] Node 22 or newer is required to run this suite (loads ESM logic from lib/wallet-core.js).');
  process.exit(1);
}


const prisma = new PrismaClient();
const results = [];

function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ` — ${extra}` : ''}`);
}

async function main() {
  const course = await prisma.course.findFirst({ where: { isPublished: true } });
  if (!course) throw new Error('محتاج كورس منشور (شغّل seed --demo)');

  const lesson = await prisma.lesson.create({
    data: { courseId: course.id, title: 'درس للاختبار المالي', price: 100, isFree: false, sortOrder: 500 },
  });

  const student = await prisma.user.create({
    data: { name: 'طالب فلوس', phone: `019${Date.now() % 100000000}`, role: 'student', passwordHash: await bcrypt.hash('money12345', 10) },
  });

  try {
    // 1) موافقة مزدوجة على نفس الطلب = إيداع واحد
    const request = await prisma.topupRequest.create({
      data: { userId: student.id, amount: 150, reference: 'TEST-1' },
    });

    const first = await approveTopupTx(prisma, { requestId: request.id, actorId: null });
    const second = await approveTopupTx(prisma, { requestId: request.id, actorId: null });
    const afterDouble = await balanceOf(prisma, student.id);

    check('الموافقة المزدوجة بتضيف مرة واحدة', first.ok && !second.ok && afterDouble === 150, `الرصيد ${afterDouble}`);

    // 2) رصيد مش كفاية
    const expensive = await prisma.lesson.create({
      data: { courseId: course.id, title: 'درس غالي', price: 5000, isFree: false, sortOrder: 501 },
    });
    const insufficient = await purchaseLessonTx(prisma, { userId: student.id, lessonId: expensive.id });
    check('الشراء بيرفض لو الرصيد مش كفاية', !insufficient.ok && insufficient.code === 'INSUFFICIENT', insufficient.code);

    // 3) شراء متزامن مرتين لنفس الدرس = خصم واحد
    const [a, b] = await Promise.all([
      purchaseLessonTx(prisma, { userId: student.id, lessonId: lesson.id }),
      purchaseLessonTx(prisma, { userId: student.id, lessonId: lesson.id }),
    ]);
    const balanceAfter = await balanceOf(prisma, student.id);
    const purchases = await prisma.lessonPurchase.count({ where: { userId: student.id, lessonId: lesson.id } });

    check(
      'الشراء المتزامن بيخصم مرة واحدة',
      purchases === 1 && balanceAfter === 50 && (a.ok !== b.ok),
      `رصيد ${balanceAfter} · ملكيات ${purchases}`
    );

    // 4) شراء درس مملوك بالفعل
    const again = await purchaseLessonTx(prisma, { userId: student.id, lessonId: lesson.id });
    check('الشراء التاني لنفس الدرس مرفوض', !again.ok && again.code === 'OWNED', again.code);

    // 5) الرصيد مينفعش يبقى سالب بعد أي عملية
    const negative = await balanceOf(prisma, student.id);
    check('الرصيد مش سالب', negative >= 0, `${negative}`);

    // 6) الطالب مش عنده طريقة يعدّل رصيده: أكشنز المحفظة للطالب مفيش فيها إيداع
    const walletActions = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'actions', 'wallet.js'), 'utf8');
    const adminOnly = ['approveTopup', 'rejectTopup', 'adminAdjustBalance', 'refundPurchase'].every((name) => {
      const index = walletActions.indexOf(`export async function ${name}(`);
      return index !== -1 && walletActions.slice(index, index + 240).includes('requireSuperAdminAction(');
    });
    check('الإيداع والتعديل والاسترجاع للأدمن الكامل بس (requireSuperAdminAction في كل أكشن)', adminOnly);

    // 7) الاسترجاع: بيرجّع الرصيد، وليه قيد في السجل، ومايتكررش
    const purchaseEntry = await prisma.walletEntry.findFirst({
      where: { userId: student.id, kind: 'purchase', amount: { lt: 0 } },
      orderBy: { createdAt: 'desc' },
    });
    const balanceBeforeRefund = await balanceOf(prisma, student.id);
    const refund = await refundPurchaseTx(prisma, { entryId: purchaseEntry.id, actorId: null, reason: 'اختبار' });
    const balanceAfterRefund = await balanceOf(prisma, student.id);
    check('الاسترجاع بيرجّع المبلغ للرصيد', refund.ok === true && balanceAfterRefund === balanceBeforeRefund - purchaseEntry.amount, `قبل ${balanceBeforeRefund} بعد ${balanceAfterRefund}`);
    const refundEntry = await prisma.walletEntry.findFirst({ where: { userId: student.id, kind: 'refund' } });
    check('الاسترجاع ليه قيد في السجل مربوط بالشراء', Boolean(refundEntry) && refundEntry.refType === 'refund_of' && refundEntry.refId === purchaseEntry.id, JSON.stringify(refundEntry && { kind: refundEntry.kind, refType: refundEntry.refType }));

    const doubleRefund = await refundPurchaseTx(prisma, { entryId: purchaseEntry.id, actorId: null, reason: 'اختبار' });
    const balanceAfterDouble = await balanceOf(prisma, student.id);
    check('الاسترجاع التاني لنفس الشراء مرفوض', doubleRefund.ok === false, JSON.stringify(doubleRefund));
    check('الرصيد ماتغيّرش من الاسترجاع المكرر', balanceAfterDouble === balanceAfterRefund, `${balanceAfterDouble}`);

    const notPurchase = await prisma.walletEntry.findFirst({ where: { userId: student.id, kind: 'topup' } });
    const badRefund = notPurchase ? await refundPurchaseTx(prisma, { entryId: notPurchase.id, actorId: null }) : { ok: false, code: 'NOT_PURCHASE' };
    check('استرجاع قيد مش شراء مرفوض', badRefund.ok === false && badRefund.code === 'NOT_PURCHASE', JSON.stringify(badRefund));
  } finally {
    await prisma.walletEntry.deleteMany({ where: { userId: student.id } });
    await prisma.topupRequest.deleteMany({ where: { userId: student.id } });
    await prisma.lessonPurchase.deleteMany({ where: { userId: student.id } });
    await prisma.lesson.deleteMany({ where: { id: { in: [lesson.id] } } });
    await prisma.user.delete({ where: { id: student.id } }).catch(() => {});
    await prisma.$disconnect();
  }

  const failed = results.filter((row) => !row.ok);
  console.log(`\n${results.length - failed.length}/${results.length} نجحوا`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error('فشل الاختبار:', error);
  process.exit(1);
});
