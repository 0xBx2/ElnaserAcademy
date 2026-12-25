import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { activeEnrollments } from '@/lib/access';
import { num } from '@/lib/format';
import { Play } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تقدمي' };

export default async function ProgressPage() {
  const user = await requireUser('/progress');
  const enrollments = await activeEnrollments(user.id);
  const courseIds = enrollments.map((row) => row.courseId);

  const [lessons, done, attempts] = await Promise.all([
    prisma.lesson.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, title: true, courseId: true, duration: true },
    }),
    prisma.lessonProgress.findMany({ where: { userId: user.id, courseId: { in: courseIds } }, select: { lessonId: true, courseId: true } }),
    prisma.attempt.findMany({
      where: { userId: user.id, status: 'submitted' },
      orderBy: { submittedAt: 'desc' },
      take: 10,
      include: { exam: { select: { title: true, passScore: true, course: { select: { id: true, title: true } } } } },
    }),
  ]);

  const doneIds = new Set(done.map((row) => row.lessonId));

  // كل مادة: إجمالي حصصها، اللي خلصه، والحصة اللي يكمّل منها
  const bySubject = new Map();
  for (const row of enrollments) {
    const subject = row.course?.subject?.name || row.course?.title || 'دروس';
    const entry = bySubject.get(subject) || { subject, total: 0, done: 0, next: null };
    const courseLessons = lessons.filter((l) => l.courseId === row.courseId);
    entry.total += courseLessons.length;
    entry.done += courseLessons.filter((l) => doneIds.has(l.id)).length;
    if (!entry.next) entry.next = courseLessons.find((l) => !doneIds.has(l.id)) || null;
    bySubject.set(subject, entry);
  }
  const rows = [...bySubject.values()];

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">تقدمي</span>
          <h1>إنت واصل لفين</h1>
          <p>نسبة إتمام كل مادة، والحصة اللي تكمّل منها، ودرجات امتحاناتك.</p>
        </div>
      </div>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">01</span>
            <h2>المواد</h2>
          </div>
          {rows.length ? (
            <ul className="en-tlist">
              {rows.map((row) => {
                const percent = row.total ? Math.round((row.done / row.total) * 100) : 0;
                return (
                  <li className="en-trow" key={row.subject}>
                    <div style={{ flex: 1 }}>
                      <b>{row.subject}</b>
                      <p>{num(row.done)} من {num(row.total)} حصة · {percent}%</p>
                      <div className="progress" style={{ marginTop: 10, maxWidth: 360 }}>
                        <span style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                    {row.next ? (
                      <a className="btn btn-ghost btn-sm" href={`/courses/${row.next.courseId}/lessons/${row.next.id}`}>
                        <Play width={14} height={14} /> كمّل: {row.next.title}
                      </a>
                    ) : row.total ? (
                      <span className="en-status en-status-approved">خلصت المادة</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="en-empty-note">لسه مشترك في مادة؟ <a href="/subscribe">اختار مادتك</a>.</p>
          )}
        </div>
      </section>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">02</span>
            <h2>آخر الامتحانات</h2>
          </div>
          {attempts.length ? (
            <ul className="en-tlist">
              {attempts.map((row) => (
                <li className="en-trow" key={row.id}>
                  <div>
                    <b>{row.exam?.title || 'امتحان'}</b>
                    <p>{row.exam?.course?.title || ''}</p>
                  </div>
                  <span className={`en-status ${Number(row.score) >= Number(row.exam?.passScore || 50) ? 'en-status-approved' : ''}`}>
                    {num(Math.round(Number(row.score) || 0))}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش امتحانات مسلّمة لحد الآن.</p>
          )}
        </div>
      </section>
    </>
  );
}
