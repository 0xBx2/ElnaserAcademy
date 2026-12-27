import crypto from 'node:crypto';
import { resolveMediaSecret } from './media-secret.js';

/**
 * توكن قصير العمر لملفات الفيديو والمذكرات.
 * مربوط بمعرّف الملف وبمعرّف الطالب صاحب الجلسة، فمشاركة الرابط مع حد تاني
 * أو استخدامه بعد انتهاء صلاحيته بيرجع 403.
 */
function key() {
  // المفتاح بيتحل وقت الاستخدام: من البيئة أو من ملف ثابت في مجلد البيانات
  try {
    return resolveMediaSecret();
  } catch {
    return null;
  }
}

export function signMedia({ kind, id, userId, ttlSeconds = 300 }) {
  const k = key();
  if (!k) return '';
  const exp = Math.floor(Date.now() / 1000) + Math.max(30, Number(ttlSeconds) || 300);
  const payload = `${kind}:${id}:${userId}:${exp}`;
  const sig = crypto.createHmac('sha256', k).update(payload).digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyMedia(token, { kind, id, userId }) {
  const k = key();
  if (!k) return { ok: false, reason: 'no-secret' };
  const raw = String(token || '');
  const dot = raw.indexOf('.');
  if (dot < 1) return { ok: false, reason: 'malformed' };
  const exp = Number(raw.slice(0, dot));
  const sig = raw.slice(dot + 1);
  if (!Number.isFinite(exp) || !sig) return { ok: false, reason: 'malformed' };
  if (Math.floor(Date.now() / 1000) > exp) return { ok: false, reason: 'expired' };
  const expected = crypto.createHmac('sha256', k).update(`${kind}:${id}:${userId}:${exp}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'bad-signature' };
  return { ok: true };
}
