'use server';

/**
 * إدارة المواد والمدرّسين — أدمن بس.
 * المادة: عربي/رياضيات/إنجليزي... والمدرّس تابع لمادة واحدة.
 */

import { revalidatePath } from 'next/cache';
import { flashRedirect as redirect } from '@/lib/flash';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { bool, safeInt } from '@/lib/format';
import { audit } from '@/lib/audit';

function text(formData, key, fallback = '') {
  const value = formData.get(key);
  return value === null ? fallback : String(value).trim();
}

function bump(paths) {
  for (const path of paths) revalidatePath(path);
}

/** slug لطيف من الاسم الإنجليزي أو العربي، وبنتأكد إنه مش مستخدم. */
async function uniqueSlug(raw, fallbackId) {
  const base = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const seed = base || `subject-${String(fallbackId || Date.now()).slice(-6)}`;
  let slug = seed;
  let n = 2;
  while (await prisma.subject.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${seed}-${n}`;
    n += 1;
  }
  return slug;
}

/* ============================ المواد ============================ */

export async function subjectCreate(formData) {
  const actor = await requireAdmin();
  const name = text(formData, 'name');
  if (!name) await redirect('/admin/subjects?err=' + encodeURIComponent('اسم المادة مطلوب'));

  const slug = await uniqueSlug(text(formData, 'slug') || text(formData, 'nameEn'), name);
  const subject = await prisma.subject.create({
    data: {
      name,
      nameEn: text(formData, 'nameEn') || null,
      slug,
      icon: text(formData, 'icon') || null,
      color: text(formData, 'color', 'violet') || 'violet',
      description: text(formData, 'description') || null,
      sortOrder: safeInt(formData.get('sortOrder'), 0),
      isPublished: bool(formData.get('isPublished')),
    },
  });

  bump(['/', '/courses', '/admin/subjects', '/teachers']);
  await audit({ actor, action: 'subject.create', targetType: 'subject', targetId: subject.id, meta: name });
  await redirect('/admin/subjects?ok=' + encodeURIComponent('اتضافت المادة'));
}

export async function subjectUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const name = text(formData, 'name');
  if (!id || !name) await redirect('/admin/subjects?err=' + encodeURIComponent('بيانات ناقصة'));

  await prisma.subject.update({
    where: { id },
    data: {
      name,
      nameEn: text(formData, 'nameEn') || null,
      icon: text(formData, 'icon') || null,
      color: text(formData, 'color', 'violet') || 'violet',
      description: text(formData, 'description') || null,
      sortOrder: safeInt(formData.get('sortOrder'), 0),
      isPublished: bool(formData.get('isPublished')),
    },
  });

  bump(['/', '/courses', '/admin/subjects', '/teachers']);
  await audit({ actor, action: 'subject.update', targetType: 'subject', targetId: id, meta: name });
  await redirect('/admin/subjects?ok=' + encodeURIComponent('تم حفظ المادة'));
}

export async function subjectDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) await redirect('/admin/subjects');

  const courses = await prisma.course.count({ where: { subjectId: id } });
  if (courses) {
    await redirect('/admin/subjects?err=' + encodeURIComponent('المادة فيها كورسات — انقلها لمادة تانية الأول'));
  }

  await prisma.subject.delete({ where: { id } });
  bump(['/', '/courses', '/admin/subjects', '/teachers']);
  await audit({ actor, action: 'subject.delete', targetType: 'subject', targetId: id });
  await redirect('/admin/subjects?ok=' + encodeURIComponent('اتمسحت المادة'));
}

/* ============================ المدرّسين ============================ */

export async function teacherCreate(formData) {
  const actor = await requireAdmin();
  const name = text(formData, 'name');
  const subjectId = text(formData, 'subjectId');
  if (!name || !subjectId) await redirect('/admin/teachers?err=' + encodeURIComponent('اسم المدرّس والمادة مطلوبين'));

  const teacher = await prisma.teacher.create({
    data: {
      subjectId,
      name,
      title: text(formData, 'title') || null,
      bio: text(formData, 'bio') || null,
      photo: text(formData, 'photo') || null,
      phone: text(formData, 'phone') || null,
      whatsapp: text(formData, 'whatsapp') || null,
      email: text(formData, 'email') || null,
      sortOrder: safeInt(formData.get('sortOrder'), 0),
      isActive: bool(formData.get('isActive')),
    },
  });

  bump(['/teachers', '/admin/teachers']);
  await audit({ actor, action: 'teacher.create', targetType: 'teacher', targetId: teacher.id, meta: name });
  await redirect('/admin/teachers?ok=' + encodeURIComponent('اتضاف المدرّس'));
}

export async function teacherUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const name = text(formData, 'name');
  const subjectId = text(formData, 'subjectId');
  if (!id || !name || !subjectId) await redirect('/admin/teachers?err=' + encodeURIComponent('بيانات ناقصة'));

  await prisma.teacher.update({
    where: { id },
    data: {
      subjectId,
      name,
      title: text(formData, 'title') || null,
      bio: text(formData, 'bio') || null,
      photo: text(formData, 'photo') || null,
      phone: text(formData, 'phone') || null,
      whatsapp: text(formData, 'whatsapp') || null,
      email: text(formData, 'email') || null,
      sortOrder: safeInt(formData.get('sortOrder'), 0),
      isActive: bool(formData.get('isActive')),
    },
  });

  bump(['/teachers', '/admin/teachers']);
  await audit({ actor, action: 'teacher.update', targetType: 'teacher', targetId: id, meta: name });
  await redirect('/admin/teachers?ok=' + encodeURIComponent('تم حفظ المدرّس'));
}

export async function teacherDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) await redirect('/admin/teachers');

  const courses = await prisma.course.count({ where: { teacherId: id } });
  if (courses) {
    await redirect('/admin/teachers?err=' + encodeURIComponent('المدرّس عليه كورسات — انقلها لمدرّس تاني الأول'));
  }

  await prisma.teacher.delete({ where: { id } });
  bump(['/teachers', '/admin/teachers']);
  await audit({ actor, action: 'teacher.delete', targetType: 'teacher', targetId: id });
  await redirect('/admin/teachers?ok=' + encodeURIComponent('اتمسح المدرّس'));
}
