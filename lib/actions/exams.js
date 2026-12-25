'use server';

import crypto from 'node:crypto';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import { courseAccess } from '@/lib/access';
import { emailGate } from '@/lib/verify-gate';
import { audit } from '@/lib/audit';
import { isExamLive } from '@/lib/exam-window';
import { rateLimit } from '@/lib/ratelimit';
import { startAttemptTx, claimSubmission } from '@/lib/exam-attempt';

/** بيبدأ محاولة جديدة، أو بيرجع لمحاولة مفتوحة موجودة. */
export async function startAttempt(formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const blocked = await emailGate(user);
  if (blocked) redirect(`/dashboard?verify=1`);

  const startLimit = rateLimit(`exam-start:${user.id}`, 40, 60 * 60 * 1000);
  if (!startLimit.ok) redirect(`/courses?err=${encodeURIComponent('فتحت امتحانات كتير. استنى شوية وجرّب تاني.')}`);

  const examId = String(formData.get('examId') || '');
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam || !isExamLive(exam)) redirect('/courses');

  const access = await courseAccess(user, exam.courseId);
  if (!access.allowed) redirect(`/courses/${exam.courseId}`);

  // محاولة لسه مفتوحة؟ نكمّلها بدل ما نبدأ واحدة جديدة
  const open = await prisma.attempt.findFirst({
    where: { examId, userId: user.id, status: 'open' },
    orderBy: { startedAt: 'desc' },
  });

  if (open) {
    const endsAt = open.startedAt.getTime() + exam.durationMinutes * 60 * 1000;
    if (Date.now() < endsAt + 60 * 1000) {
      redirect(`/exams/${examId}/take?attempt=${open.id}`);
    }
    // وقتها خلص: بنسجّلها كمحاولة منتهية بدرجة صفر
    await prisma.attempt.update({
      where: { id: open.id },
      data: { status: 'submitted', submittedAt: new Date(), score: 0, answers: '{}' },
    });
  }

  // العد والإنشاء في معاملة واحدة (lib/exam-attempt.js): طلبين متزامنين مش هيعدّوا الحد
  let attempt = null;
  try {
    const result = await startAttemptTx(prisma, {
      examId,
      userId: user.id,
      maxAttempts: exam.maxAttempts,
      durationMinutes: exam.durationMinutes,
    });
    attempt = result.attempt;
  } catch (error) {
    if (error.code === 'LIMIT') redirect(`/exams/${examId}?limit=1`);
    throw error;
  }

  redirect(`/exams/${examId}/take?attempt=${attempt.id}`);
}

/** تسليم الامتحان وحساب الدرجة. */
export async function submitAttempt(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const submitLimit = rateLimit(`exam-submit:${user.id}`, 30, 60 * 60 * 1000);
  if (!submitLimit.ok) return { error: 'تسليمات كتير. استنى شوية وجرّب تاني.' };

  const attemptId = String(formData.get('attemptId') || '');

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { exam: { include: { questions: { orderBy: { sortOrder: 'asc' } } } } },
  });

  if (!attempt || attempt.userId !== user.id) return { error: 'المحاولة مش موجودة.' };
  if (attempt.status !== 'open') redirect(`/exams/${attempt.examId}/result/${attempt.id}`);

  // امتحان مفيهوش أسئلة: مايتقفلش محاولة الطالب على الفاضي
  const questions = attempt.exam.questions;
  if (!questions.length) return { error: 'الامتحان ده مفيهوش أسئلة. كلّم الأستاذ.' };

  // الوقت بيتفرض من السيرفر، والتسليم بيتم حجزه ذريًا (lib/exam-attempt.js)
  const claim = await claimSubmission(prisma, { attemptId: attempt.id, userId: user.id });
  if (claim.status === 'already' || claim.status === 'missing') {
    redirect(`/exams/${attempt.examId}/result/${attempt.id}`);
  }
  if (claim.status === 'late') {
    redirect(`/exams/${attempt.examId}/result/${attempt.id}?late=1`);
  }

  const answers = {};
  let earned = 0;
  let totalPoints = 0;

  for (const question of questions) {
    totalPoints += question.points;
    const raw = formData.get(`q_${question.id}`);
    const picked = raw === null ? -1 : Number(raw);
    answers[question.id] = Number.isFinite(picked) ? picked : -1;
    if (picked === question.correctIndex) earned += question.points;
  }

  const percent = totalPoints ? Math.round((earned / totalPoints) * 100) : 0;

  await prisma.attempt.update({
    where: { id: attempt.id },
    data: {
      answers: JSON.stringify(answers),
      score: percent,
      total: totalPoints,
      status: 'submitted',
      submittedAt: new Date(),
    },
  });

  redirect(`/exams/${attempt.examId}/result/${attempt.id}`);
}

/**
 * استيراد أسئلة جملة واحدة لامتحان.
 * كل سطر: نص السؤال | اختيار1 | اختيار2 | اختيار3 | اختيار4 | رقم الإجابة الصح (1-4) | الموضوع | الصعوبة | الشرح
 * الحقول من الموضوع ورايح اختيارية.
 */
export async function importExamQuestions(formData) {
  await requireAdmin();
  const examId = String(formData.get('examId') || '');
  const block = String(formData.get('questions') || '');
  const back = `/admin/exams/${examId}`;
  if (!examId) redirect('/admin/exams?err=' + encodeURIComponent('اختار الامتحان الأول'));
  if (!block.trim()) redirect(`${back}?err=` + encodeURIComponent('الصق الأسئلة الأول'));

  const exam = await prisma.exam.findUnique({ where: { id: examId }, select: { id: true, questions: { select: { sortOrder: true } } } });
  if (!exam) redirect('/admin/exams?err=' + encodeURIComponent('الامتحان مش موجود'));

  const { DIFFICULTY_KEYS } = await import('@/lib/exam-meta');
  const levels = new Set(DIFFICULTY_KEYS);

  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  let order = (exam.questions.reduce((max, question) => Math.max(max, question.sortOrder), -1)) + 1;
  const created = [];
  const skipped = [];

  for (const [index, line] of lines.entries()) {
    const cells = line.split('|').map((cell) => cell.trim());
    const [text, ...rest] = cells;
    if (cells.length < 6 || !text) {
      skipped.push(`سطر ${index + 1}: محتاج ٦ خانات على الأقل`);
      continue;
    }
    const options = rest.slice(0, 4).filter(Boolean);
    const correct = Number(rest[4]);
    const topic = rest[5] || '';
    const difficulty = rest[6] || '';
    const explanation = rest[7] || '';

    if (options.length < 2) { skipped.push(`سطر ${index + 1}: اختيارين على الأقل`); continue; }
    if (!Number.isInteger(correct) || correct < 1 || correct > options.length) { skipped.push(`سطر ${index + 1}: رقم الإجابة الصح لازم 1-${options.length}`); continue; }
    if (difficulty && !levels.has(difficulty)) { skipped.push(`سطر ${index + 1}: الصعوبة «${difficulty}» مش معروفة`); continue; }

    await prisma.question.create({
      data: {
        examId,
        topic: topic || null,
        difficulty: difficulty || null,
        text,
        options: JSON.stringify(options),
        correctIndex: correct - 1,
        points: 1,
        explanation: explanation || null,
        sortOrder: order,
      },
    });
    order += 1;
    created.push(index + 1);
  }

  await audit({
    actor: await requireAdmin(),
    action: 'exam.questions_imported',
    targetType: 'exam',
    targetId: examId,
    meta: `اتضاف ${created.length} · اتخطى ${skipped.length}`,
  });

  const message = `اتضاف ${created.length} سؤال${skipped.length ? ` · اتخطى ${skipped.length}: ${skipped.slice(0, 3).join(' · ')}` : ''}`;
  // الرسالة بتتحفظ كمان في كوكي قصير العمر: لو الراوتر عمل تحديث للصفحة بدل ما يمشي
  // على redirect، الصفحة بترندر الرسالة من الكوكي بدل ما تضيع.
  const jar = await cookies();
  jar.set('exam_import_flash', encodeURIComponent(message), { path: '/admin/exams', maxAge: 30, sameSite: 'lax' });
  revalidatePath(back);
  redirect(`${back}?${created.length ? 'ok' : 'err'}=` + encodeURIComponent(message));
}
