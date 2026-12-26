import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { DEVICE_COOKIE, DEVICE_COOKIE_LEGACY, readCookie } from './cookies.js';

export { DEVICE_COOKIE, DEVICE_COOKIE_LEGACY } from './cookies.js';

/** مفتاح جهاز عشوائي (بيتحفظ في كوكي على المتصفح وفي حساب الطالب). */
export function newDeviceKey() {
  return crypto.randomBytes(18).toString('base64url');
}

/** مفتاح الجهاز الحالي من الكوكي (أو null). */
export async function currentDeviceKey() {
  const jar = await cookies();
  return readCookie(jar, DEVICE_COOKIE, DEVICE_COOKIE_LEGACY);
}
