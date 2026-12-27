import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import paths from './paths.cjs';

/**
 * مفتاح توقيع لينكات الملفات (فيديو ومذكرات).
 *
 * الترتيب: MEDIA_SECRET من البيئة، وبعده AUTH_SECRET، ولو الاتنين مش موجودين
 * بيتعمل مفتاح عشوائي بيتحفظ في مجلد البيانات (media-secret، صلاحية 0600)
 * وبيتقري تاني في كل تشغيل — يعني اللينكات ماتبوظش مع الريستارت.
 */

const MIN_LENGTH = 32;
let cache = { dir: null, value: null };

/** مسار ملف المفتاح داخل مجلد البيانات (مش جوه public). */
export function mediaSecretPath() {
  return path.join(paths.dataDir(), 'media-secret');
}

function readFileSecret(file) {
  try {
    const value = fs.readFileSync(file, 'utf8').trim();
    return value.length >= MIN_LENGTH ? value : null;
  } catch {
    return null;
  }
}

function createFileSecret(file) {
  const secret = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    // wx: مايكتبش فوق ملف موجود — لو عملية تانية سبقتنا بنقرا اللي كتبته
    fs.writeFileSync(file, `${secret}\n`, { mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error && error.code === 'EEXIST') {
      const existing = readFileSecret(file);
      if (existing) return existing;
    }
    throw error;
  }
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // نظام ملفات مش بيدعم chmod — الملف لسه مش مقروء للعامة بالضرورة
  }
  // سطر واحد بس، من غير المفتاح نفسه
  console.log(`[media-secret] اتعمل مفتاح توقيع جديد للملفات واتحفظ في ${file} (القيمة مش بتتطبع ولا بتتبعت)`);
  return secret;
}

/** المفتاح الحالي — من البيئة أو من ملف ثابت في مجلد البيانات. */
export function resolveMediaSecret() {
  const fromEnv = String(process.env.MEDIA_SECRET || process.env.AUTH_SECRET || '').trim();
  if (fromEnv) return fromEnv;

  const dir = paths.dataDir();
  if (cache.value && cache.dir === dir) return cache.value;

  const file = mediaSecretPath();
  let value = readFileSecret(file);
  if (!value) {
    try {
      value = createFileSecret(file);
    } catch (error) {
      // مجلد البيانات مش قابل للكتابة: مفتاح مؤقت للعملية الحالية بس
      value = crypto.randomBytes(32).toString('hex');
      console.error(`[media-secret] مش قادر أكتب ${file} (${error.message}) — مفتاح مؤقت، ولينكات الملفات هتبطل مع أول ريستارت`);
    }
  }
  cache = { dir, value };
  return value;
}

/** للاختبارات: ينسى المفتاح المخزّن في الذاكرة. */
export function resetMediaSecretCache() {
  cache = { dir: null, value: null };
}
