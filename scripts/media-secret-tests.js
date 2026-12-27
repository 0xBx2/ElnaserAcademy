'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار مفتاح توقيع الملفات:
 * - من غير MEDIA_SECRET بيتعمل مفتاح ويتحفظ في مجلد البيانات (0600).
 * - عمليتين مختلفتين على نفس مجلد البيانات بيوقّعوا بنفس المفتاح (الثبات).
 * - مجلد بيانات تاني = مفتاح تاني، فالتوكن مايتحققش.
 * - MEDIA_SECRET في البيئة بيغلب الملف.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const MODULE = `file://${path.join(__dirname, '..', 'lib', 'media-token.js')}`;
let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

/** عملية منفصلة: بتوقّع أو بتتحقق، وبترجع JSON. */
function run(code, env) {
  const script = `
    const mod = await import(${JSON.stringify(MODULE)});
    const out = ${code};
    console.log(JSON.stringify(out));
  `;
  const raw = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, MEDIA_SECRET: '', AUTH_SECRET: '', ...env },
    encoding: 'utf8',
  });
  return JSON.parse(raw.trim().split('\n').pop());
}

const sign = (env) => run(`mod.signMedia({ kind: 'video', id: 'les1', userId: 'u1', ttlSeconds: 600 })`, env);
const verify = (token, env) => run(`mod.verifyMedia(${JSON.stringify(token)}, { kind: 'video', id: 'les1', userId: 'u1' })`, env);

(async () => {
  const dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'media-secret-a-'));
  const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'media-secret-b-'));
  try {
    // 1) أول عملية بتعمل المفتاح
    const tokenA = sign({ DATA_DIR: dirA });
    const file = path.join(dirA, 'media-secret');
    check('التوكن بيتوقّع من غير MEDIA_SECRET', typeof tokenA === 'string' && tokenA.includes('.'), String(tokenA).slice(0, 20));
    check('الملف اتعمل في مجلد البيانات', fs.existsSync(file));
    const mode = fs.statSync(file).mode & 0o777;
    check('صلاحية الملف 0600', mode === 0o600, mode.toString(8));
    const content = fs.readFileSync(file, 'utf8').trim();
    check('المفتاح المحفوظ طويل وعشوائي', /^[a-f0-9]{64}$/.test(content), `${content.length} حرف`);

    // 2) عملية تانية بنفس المجلد: نفس المفتاح
    check('عملية تانية بنفس المجلد بتتحقق من نفس التوكن', verify(tokenA, { DATA_DIR: dirA }).ok === true);
    const tokenA2 = sign({ DATA_DIR: dirA });
    check('التوقيع ثابت بين العمليات', verify(tokenA2, { DATA_DIR: dirA }).ok === true && verify(tokenA, { DATA_DIR: dirA }).ok === true);
    const after = fs.readFileSync(file, 'utf8').trim();
    check('المفتاح ماعملش توليد جديد', after === content);

    // 3) مجلد تاني: مفتاح تاني
    const other = verify(tokenA, { DATA_DIR: dirB });
    check('توكن من مجلد بيانات تاني مايتحققش', other.ok === false && other.reason === 'bad-signature', JSON.stringify(other));
    check('المجلد التاني عمل ملفه الخاص', fs.existsSync(path.join(dirB, 'media-secret')));

    // 4) البيئة بتغلب الملف
    const envToken = sign({ DATA_DIR: dirA, MEDIA_SECRET: 'x'.repeat(48) });
    const envVerifyHere = verify(envToken, { DATA_DIR: dirA });
    check('MEDIA_SECRET من البيئة بيغلب الملف', envVerifyHere.ok === false, JSON.stringify(envVerifyHere));
    check('ونفس مفتاح البيئة بيتحقق في عملية تانية', verify(envToken, { DATA_DIR: dirA, MEDIA_SECRET: 'x'.repeat(48) }).ok === true);

    // 5) التوكن المنتهي مرفوض
    const shortToken = run(`mod.signMedia({ kind: 'video', id: 'les1', userId: 'u1', ttlSeconds: 30 })`, { DATA_DIR: dirA });
    const expired = verify(shortToken.replace(/^\d+/, String(Math.floor(Date.now() / 1000) - 10)), { DATA_DIR: dirA });
    check('التوكن المنتهي مرفوض', expired.ok === false && expired.reason === 'expired', JSON.stringify(expired));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
