/**
 * أسماء الكوكيز في مكان واحد.
 *
 * الأسماء القديمة (elshehab_*) لسه بتتقري كمرحلة انتقالية: أي حد عنده جلسة
 * أو تذكرة تحقق قديمة ما يتطردش، وأول ما يعمل دخول جديد بياخد الاسم الجديد.
 */

export const SESSION_COOKIE = 'naser_session';
export const SESSION_COOKIE_LEGACY = 'elshehab_session';

export const TWO_FA_COOKIE = 'naser_2fa';
export const TWO_FA_COOKIE_LEGACY = 'elshehab_2fa';

export const DEVICE_COOKIE = 'naser-device';
export const DEVICE_COOKIE_LEGACY = 'elshehab-device';

/** قراءة كوكي بالاسم الجديد، وبعدين القديم لو الجديد مش موجود. */
export function readCookie(jar, name, legacy) {
  const fresh = jar.get(name)?.value;
  if (fresh) return fresh;
  return legacy ? jar.get(legacy)?.value || null : null;
}

/** مسح الاسمين مع بعض عند الخروج أو انتهاء التذكرة. */
export function clearCookie(jar, name, legacy) {
  jar.delete(name);
  if (legacy) jar.delete(legacy);
}
