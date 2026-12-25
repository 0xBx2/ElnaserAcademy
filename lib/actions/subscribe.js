'use server';

import { flashRedirect as redirect } from '@/lib/flash';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { requestSubscription, PLANS } from '@/lib/subscriptions';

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
