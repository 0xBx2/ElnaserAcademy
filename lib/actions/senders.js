'use server';

import { flashRedirect as redirect } from '@/lib/flash';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { requireSuperAdminAction } from '@/lib/guards';
import { addSender, updateSender, removeSender, drainQueue } from '@/lib/senders';

async function requireAdminUser() {
  // البوتات فيها مفاتيح إرسال وحدود يومية — للأدمن الكامل بس
  return requireSuperAdminAction('/admin/senders');
}

async function unusedLegacyGuard() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') await redirect('/login?next=%2Fadmin%2Fsenders');
  return user;
}

export async function addSenderAction(formData) {
  await requireAdminUser();
  try {
    await addSender({
      label: formData.get('label'),
      phone: formData.get('phone'),
      endpoint: formData.get('endpoint'),
      token: formData.get('token'),
      dailyCap: formData.get('dailyCap'),
    });
  } catch (error) {
    if (String((error && error.digest) || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect('/admin/senders?err=' + encodeURIComponent(String(error.message || 'مشكلة')));
  }
  revalidatePath('/admin/senders');
  await redirect('/admin/senders?ok=1');
}

export async function updateSenderAction(formData) {
  await requireAdminUser();
  const id = String(formData.get('id') || '');
  const isActive = formData.get('isActive');
  await updateSender(id, {
    ...(isActive !== null ? { isActive: String(isActive) === '1' } : {}),
    ...(formData.get('dailyCap') !== null ? { dailyCap: formData.get('dailyCap') } : {}),
  });
  revalidatePath('/admin/senders');
  await redirect('/admin/senders?ok=1');
}

export async function removeSenderAction(formData) {
  await requireAdminUser();
  const id = String(formData.get('id') || '');
  await removeSender(id);
  revalidatePath('/admin/senders');
  await redirect('/admin/senders?ok=1');
}

export async function drainQueueAction() {
  await requireAdminUser();
  const res = await drainQueue({ limit: 100 });
  revalidatePath('/admin/senders');
  await redirect('/admin/senders?ok=' + encodeURIComponent(`اتبعت ${res.sent} · فشل ${res.failed} · مستني ${res.queued}`));
}
