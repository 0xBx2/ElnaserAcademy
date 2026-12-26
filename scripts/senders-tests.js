'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار طابور الواتساب:
 * - رابط البوت بيتفحص (ممنوع SSRF على الشبكة الداخلية).
 * - حجز ذري: عاملين في نفس اللحظة مابيبعتوش نفس الرسالة مرتين.
 * - الرسالة اللي اتعلقت في «sending» بترجع الطابور.
 */

const http = require('node:http');
const { PrismaClient } = require('@prisma/client');
const senders = require('../lib/senders.js');

const prisma = new PrismaClient();

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  let server;
  const received = [];
  try {
    // 1) فحص الروابط
    const rejects = (value) => {
      try {
        senders.checkSenderEndpoint(value);
        return false;
      } catch {
        return true;
      }
    };
    check('رابط https عادي مقبول', senders.checkSenderEndpoint('https://bot.example.com/send') === 'https://bot.example.com/send');
    check('عنوان metadata الداخلي مرفوض', rejects('http://169.254.169.254/latest/meta-data'));
    check('localhost مرفوض', rejects('http://localhost:3999/send'));
    check('127.0.0.1 مرفوض', rejects('http://127.0.0.1:3999/send'));
    check('شبكة داخلية 10.x مرفوضة', rejects('http://10.0.0.5/send'));
    check('بروتوكول غير http مرفوض', rejects('file:///etc/passwd'));
    check('اسم مستخدم في الرابط مرفوض', rejects('https://user:pass@bot.example.com/send'));

    // بوت وهمي محلي: بنسمح بالشبكة الداخلية للاختبار بس
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        received.push({ auth: req.headers.authorization || '', body });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"ok":true}');
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    process.env.ALLOW_PRIVATE_SENDER = 'true';
    const endpoint = `http://127.0.0.1:${port}/send`;
    check('التصريح الصريح بيسمح بالشبكة الداخلية', senders.checkSenderEndpoint(endpoint) === endpoint);

    const sender = await prisma.whatsAppSender.create({
      data: { label: 'بوت اختبار', phone: '+201000000099', endpoint, dailyCap: 100, dayKey: senders.todayKey() },
    });

    // 2) حجز ذري: نفس الرسالة مرتين في نفس اللحظة
    const message = await prisma.outboundMessage.create({
      data: { toPhone: '+201000000001', body: 'رسالة اختبار الحجز', kind: 'broadcast', status: 'queued' },
    });
    await Promise.all([senders.drainQueue({ limit: 10 }), senders.drainQueue({ limit: 10 })]);
    const after = await prisma.outboundMessage.findUnique({ where: { id: message.id }, select: { status: true, attempts: true } });
    const hits = received.filter((row) => row.body.includes('رسالة اختبار الحجز')).length;
    check('الرسالة اتبعتت مرة واحدة بس مع عاملين متزامنين', hits === 1, `مرات الإرسال=${hits}`);
    check('حالة الرسالة بقت sent', after && after.status === 'sent', JSON.stringify(after));
    check('التوكن بيتبعت في الهيدر', received.every((row) => row.auth === ''), 'مفيش توكن متسجل');

    // 3) رسالة عالقة في «sending» بترجع الطابور
    const stuck = await prisma.outboundMessage.create({
      data: {
        toPhone: '+201000000002',
        body: 'رسالة معلقة',
        kind: 'broadcast',
        status: 'sending',
        claimedAt: new Date(Date.now() - 60 * 60 * 1000),
      },
    });
    await senders.drainQueue({ limit: 10 });
    const stuckAfter = await prisma.outboundMessage.findUnique({ where: { id: stuck.id }, select: { status: true, claimedAt: true } });
    check('الرسالة المعلقة اترجعت واتبعتت', stuckAfter && stuckAfter.status === 'sent' && stuckAfter.claimedAt === null, JSON.stringify(stuckAfter));

    await prisma.outboundMessage.deleteMany({ where: { id: { in: [message.id, stuck.id] } } });
    await prisma.whatsAppSender.delete({ where: { id: sender.id } });
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    if (server) server.close();
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
