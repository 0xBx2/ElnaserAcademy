'use server';

import { flashRedirect as redirect } from '@/lib/flash';
import { prisma } from '@/lib/db';
import { createSession, getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { audit } from '@/lib/audit';

const MIN_LENGTH = 8;

/**
 * تغيير الباسورد المؤقت للأدمن (أول دخول).
 * الباسورد الحالي مطلوب كإثبات، والباسورد المؤقت مابيبقاش شغال بعد التغيير،
 * وكل الجلسات التانية بتتلغي.
 */
export async function changeInitialPassword(formData) {
  const user = await getCurrentUser();
  if (!user) await redirect('/login');
  if (user.role !== 'admin' || !user.mustChangePassword) await redirect('/admin');

  const current = String(formData.get('current') || '');
  const next = String(formData.get('password') || '');
  const confirm = String(formData.get('confirm') || '');

  const fail = async (message) => redirect(`/account/change-password?first=1&err=${encodeURIComponent(message)}`);

  if (!(await verifyPassword(current, user.passwordHash))) await fail('كلمة السر الحالية مش صح.');
  if (next.length < MIN_LENGTH) await fail(`كلمة السر الجديدة لازم تكون ${MIN_LENGTH} حروف أو أكتر.`);
  if (next !== confirm) await fail('كلمة السر الجديدة وتأكيدها مش متطابقين.');
  if (await verifyPassword(next, user.passwordHash)) await fail('اختار كلمة سر مختلفة عن المؤقتة.');

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });
  // كل الجلسات التانية بتتقفل، وبنجدد جلسة الجهاز ده عشان المستخدم مايتطردش
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id);

  await audit({
    actor: user,
    action: 'auth.initial_password_changed',
    targetType: 'user',
    targetId: user.id,
    meta: 'الأدمن غيّر الباسورد المؤقت في أول دخول',
  });

  await redirect('/admin?ok=' + encodeURIComponent('كلمة السر اتغيرت. الباسورد المؤقت مابقاش شغال.'));
}

/**
 * أي حساب داخل بيغيّر كلمة السر بتاعته.
 * الباسورد الحالي مطلوب، والجلسات التانية بتتلغي — الجهاز ده بيفضل داخل.
 */
export async function changeOwnPassword(formData) {
  const user = await getCurrentUser();
  if (!user) await redirect('/login?next=%2Faccount%2Fpassword');

  const current = String(formData.get('current') || '');
  const next = String(formData.get('password') || '');
  const confirm = String(formData.get('confirm') || '');

  const fail = async (message) => redirect(`/account/password?err=${encodeURIComponent(message)}`);

  if (!(await verifyPassword(current, user.passwordHash))) await fail('كلمة السر الحالية مش صح.');
  if (next.length < MIN_LENGTH) await fail(`كلمة السر الجديدة لازم تكون ${MIN_LENGTH} حروف أو أكتر.`);
  if (next !== confirm) await fail('كلمة السر الجديدة وتأكيدها مش متطابقين.');
  if (await verifyPassword(next, user.passwordHash)) await fail('اختار كلمة سر مختلفة عن الحالية.');

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });
  // كل الأجهزة التانية بتخرج، والجهاز اللي بيغيّر بيفضل داخل بجلسة جديدة
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id);

  await audit({
    actor: user,
    action: 'auth.password_changed',
    targetType: 'user',
    targetId: user.id,
    meta: 'المستخدم غيّر كلمة السر بنفسه من صفحة حسابه',
  });

  await redirect('/account/password?ok=' + encodeURIComponent('كلمة السر اتغيرت. أي جهاز تاني كان داخل بحسابك خرج.'));
}
