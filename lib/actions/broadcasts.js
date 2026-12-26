'use server';

import { flashRedirect as redirect } from '@/lib/flash';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { requireSuperAdminAction } from '@/lib/guards';
import { createBroadcast } from '@/lib/broadcasts';

export async function createBroadcastAction(formData) {
  // البث بيوصل لكل الطلاب — للأدمن الكامل بس
  const admin = await requireSuperAdminAction('/admin/broadcasts');

  const title = String(formData.get('title') || '');
  const body = String(formData.get('body') || '');
  const target = String(formData.get('target') || 'all');
  const targetValue = String(formData.get('targetValue') || '') || null;
  const when = String(formData.get('scheduledAt') || '');

  let res;
  try {
    res = await createBroadcast({
      title,
      body,
      target,
      targetValue,
      adminId: admin.id,
      scheduledAt: when ? new Date(when) : null,
    });
  } catch (error) {
    if (String((error && error.digest) || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect('/admin/broadcasts?err=' + encodeURIComponent(String(error.message || 'مشكلة')));
  }
  revalidatePath('/admin/broadcasts');
  await redirect('/admin/broadcasts?ok=' + encodeURIComponent(`تم جدولة الرسالة لـ ${res.recipients} طالب`));
}
