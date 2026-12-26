'use server';

import { flashRedirect as redirect } from '@/lib/flash';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { prisma as db } from '@/lib/db';
import { adminScope } from '@/lib/access';
import { requireAdminAction, requireSubjectAdminAction, requireSuperAdminAction } from '@/lib/guards';
import { requestSubscription, approveSubscription, decideSubscription, PLANS } from '@/lib/subscriptions';

/** طلب اشتراك من الطالب — بيتحول لصفحة الطلبات مع رسالة. */
export async function requestSubscriptionAction(formData) {
  const user = await getCurrentUser();
  if (!user) await redirect('/login?next=%2Fsubscribe');
  if (user.role !== 'student') await redirect('/dashboard');

  const plan = String(formData.get('plan') || PLANS.subject);
  const subjectId = String(formData.get('subjectId') || '');
  const lessonId = String(formData.get('lessonId') || '') || null;
  const teacherIds = formData.getAll('teacherIds').map(String).filter(Boolean);
  const price = Number(formData.get('price') || 0) || 0;

  let res;
  try {
    res = await requestSubscription({
      userId: user.id,
      plan,
      subjectId,
      lessonId,
      teacherIds,
      stage: user.stage || null,
      grade: user.grade || null,
      price,
    });
  } catch (error) {
    // التوجيه في Next بيتبعت كـerror — لازم يطلع بره الـcatch
    if (String(error && error.digest || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect('/subscribe?err=' + encodeURIComponent(String(error.message || 'حصلت مشكلة، جرب تاني')));
  }

  revalidatePath('/subscribe');
  if (!res.ok) {
    await redirect('/subscribe?err=' + encodeURIComponent(res.reason === 'pending-exists' ? 'عندك طلب مستني الموافقة بالفعل' : 'أنت مشترك في ده بالفعل'));
  }
  await redirect('/subscribe?ok=1');
}

/** موافقة الأدمن على طلب اشتراك — بتفتح المحتوى حسب الخطة. */
export async function approveSubscriptionAction(formData) {
  const id = String(formData.get('id') || '');
  const admin = await requireSubscriptionAdminAction(id);
  let result;
  try {
    result = await approveSubscription(id, admin.id);
  } catch (error) {
    if (String((error && error.digest) || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect('/admin/subscriptions?err=' + encodeURIComponent(String(error.message || 'مشكلة')));
  }
  revalidatePath('/admin/subscriptions');
  await redirect('/admin/subscriptions?ok=' + encodeURIComponent(`تم تفعيل الاشتراك وفتح ${result.courses} درس`));
}

/** رفض طلب. */
export async function rejectSubscriptionAction(formData) {
  const id = String(formData.get('id') || '');
  const admin = await requireSubscriptionAdminAction(id);
  await decideSubscription(id, 'rejected', admin.id);
  revalidatePath('/admin/subscriptions');
  await redirect('/admin/subscriptions?ok=' + encodeURIComponent('تم رفض الطلب'));
}

/**
 * حارس طلب الاشتراك: الباقة الكاملة بتفتح كل المواد فبتتقفل على الأدمن الكامل،
 * واشتراك المادة بيتقفل على أدمن المادة دي. الطلب نفسه بيتقري من القاعدة.
 */
async function requireSubscriptionAdminAction(subscriptionId) {
  const admin = await requireAdminAction('/admin/subscriptions');
  if (adminScope(admin).level === 'super') return admin;
  const row = subscriptionId
    ? await db.subjectSubscription.findUnique({ where: { id: String(subscriptionId) }, select: { plan: true, subjectId: true } })
    : null;
  if (!row) await redirect('/admin/subscriptions?err=' + encodeURIComponent('الطلب مش موجود'));
  if (row.plan === 'full') {
    await redirect('/admin/subscriptions?err=' + encodeURIComponent('الباقة الكاملة بتوافق عليها من الأدمن الكامل بس'));
  }
  return requireSubjectAdminAction(row.subjectId, '/admin/subscriptions');
}
