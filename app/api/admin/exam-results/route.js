import { prisma } from '@/lib/db';
import { sameOriginOk, crossSite } from '@/lib/origin';
import { adminApi, forbidden } from '@/lib/api-guard';
import { fmtDateTime } from '@/lib/format';
import { csvResponse } from '@/lib/csv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  // مصدر الطلب لازم يكون الموقع نفسه (حماية CSRF لمسارات الـAPI)
  if (!sameOriginOk(request)) return crossSite();
  const guard = await adminApi();
  if (guard.response) return guard.response;

  const url = new URL(request.url);
  const examId = url.searchParams.get('examId') || '';
  const exam = examId
    ? await prisma.exam.findUnique({
        where: { id: examId },
        select: { title: true, passScore: true, course: { select: { title: true, subjectId: true } } },
      })
    : null;
  if (!exam) return new Response('الامتحان مش موجود', { status: 404 });
  // أدمن المادة مابيصدّرش نتائج امتحان مادة تانية
  if (guard.scope.level === 'subject' && exam.course?.subjectId !== guard.scope.subjectId) {
    return forbidden('الامتحان ده مش ضمن نطاقك');
  }

  const attempts = await prisma.attempt.findMany({
    where: { examId, status: 'submitted' },
    orderBy: [{ score: 'desc' }, { submittedAt: 'asc' }],
    take: 20000,
    select: { score: true, submittedAt: true, user: { select: { name: true, phone: true, grade: true } } },
  });

  const rows = attempts.map((attempt) => [
    attempt.user.name,
    attempt.user.phone,
    attempt.user.grade || '',
    attempt.score,
    attempt.score >= exam.passScore ? 'ناجح' : 'راسب',
    fmtDateTime(attempt.submittedAt),
  ]);

  const passed = attempts.filter((attempt) => attempt.score >= exam.passScore).length;
  const average = attempts.length ? Math.round(attempts.reduce((sum, row) => sum + row.score, 0) / attempts.length) : 0;
  rows.push([], ['المتوسط', average, 'الناجحون', passed, 'من', attempts.length]);

  return csvResponse(
    `exam-${exam.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.csv`,
    ['الطالب', 'الموبايل', 'الصف', 'الدرجة', 'النتيجة', 'وقت التسليم'],
    rows,
  );
}
