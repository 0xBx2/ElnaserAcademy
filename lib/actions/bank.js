'use server';

import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { lessonAccess } from '@/lib/access';
import { scoreSet } from '@/lib/bank';

/**
 * تصحيح التدريب على السيرفر: الإجابات الصح مابتوصلش للمتصفح قبل التسليم.
 * بيرجع نتيجة كل سؤال + التفسير.
 */
export async function gradePracticeAction(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) return { error: 'سجّل دخول الأول' };

  const lessonId = String(formData.get('lessonId') || '');
  const ids = String(formData.get('questionIds') || '').split(',').filter(Boolean);
  if (!lessonId || !ids.length) return { error: 'مفيش أسئلة' };

  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { id: true, courseId: true } });
  if (!lesson) return { error: 'الحصة مش موجودة' };

  const access = await lessonAccess(user, lesson);
  if (!access.allowed) return { error: 'الحصة دي محتاجة اشتراك' };

  const rows = await prisma.bankQuestion.findMany({ where: { id: { in: ids }, lessonId }, orderBy: { createdAt: 'asc' } });
  const questions = rows.map((row) => ({
    id: row.id,
    text: row.text,
    options: JSON.parse(row.options || '[]').map(String),
    correctIndex: row.correctIndex,
    explanation: row.explanation,
  }));

  const answers = {};
  for (const id of ids) answers[id] = formData.get(`q_${id}`);
  const scored = scoreSet(questions, answers);

  return {
    done: true,
    ...scored,
    questions: questions.map((q) => ({ id: q.id, text: q.text, options: q.options })),
  };
}

import { flashRedirect as redirect } from '@/lib/flash';
import { revalidatePath } from 'next/cache';
import { addQuestion, removeQuestion, generateExam } from '@/lib/bank';

async function requireAdminUser() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') await redirect('/login?next=%2Fadmin%2Fbank');
  return user;
}

/** إضافة سؤال للبنك من شاشة الأدمن. */
export async function addBankQuestionAction(formData) {
  const admin = await requireAdminUser();
  const lessonId = String(formData.get('lessonId') || '');
  const options = [1, 2, 3, 4].map((n) => formData.get(`option${n}`)).filter((v) => String(v || '').trim());
  try {
    await addQuestion({
      lessonId,
      text: formData.get('text'),
      options,
      correctIndex: formData.get('correctIndex'),
      explanation: formData.get('explanation'),
      difficulty: String(formData.get('difficulty') || 'medium'),
      createdBy: admin.id,
    });
  } catch (error) {
    if (String((error && error.digest) || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect(`/admin/bank?lesson=${lessonId}&err=` + encodeURIComponent(String(error.message || 'مشكلة')));
  }
  revalidatePath('/admin/bank');
  await redirect(`/admin/bank?lesson=${lessonId}&ok=1`);
}

export async function removeBankQuestionAction(formData) {
  await requireAdminUser();
  const id = String(formData.get('id') || '');
  const lessonId = String(formData.get('lessonId') || '');
  await removeQuestion(id);
  revalidatePath('/admin/bank');
  await redirect(`/admin/bank?lesson=${lessonId}&ok=1`);
}

/** توليد امتحان من أسئلة البنك. */
export async function generateExamAction(formData) {
  await requireAdminUser();
  const lessonId = String(formData.get('lessonId') || '');
  const courseId = String(formData.get('courseId') || '');
  let res;
  try {
    res = await generateExam({
      lessonId,
      courseId,
      title: formData.get('title'),
      count: Number(formData.get('count') || 10),
      durationMinutes: Number(formData.get('durationMinutes') || 20),
    });
  } catch (error) {
    if (String((error && error.digest) || '').startsWith('NEXT_REDIRECT')) throw error;
    await redirect(`/admin/bank?lesson=${lessonId}&err=` + encodeURIComponent(String(error.message || 'مشكلة')));
  }
  revalidatePath('/admin/bank');
  await redirect(`/admin/bank?lesson=${lessonId}&ok=` + encodeURIComponent(`اتولّد امتحان بـ ${res.count} سؤال (مسودة، انشره من صفحة الامتحان)`));
}
