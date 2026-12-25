import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { lessonAccess } from '@/lib/access';
import { drawSet } from '@/lib/bank';
import Practice from '@/components/bank/Practice';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تدريب على الحصة' };

export default async function PracticePage({ params, searchParams }) {
  const { id, lessonId } = await params;
  const query = await searchParams;
  const user = await getCurrentUser();

  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { id: true, title: true, courseId: true } });
  if (!lesson || lesson.courseId !== id) notFound();

  const access = await lessonAccess(user, lesson);
  if (!access.allowed) {
    return (
      <div className="wrap section-tight">
        <div className="player-blocked">
          <b>التدريب ده محتاج اشتراك</b>
          <p className="small muted">اشترك في المادة عشان تحل أسئلة الحصة.</p>
          <a className="btn btn-primary" href="/subscribe">اشترك</a>
        </div>
      </div>
    );
  }

  const skip = String(query?.skip || '').split(',').filter(Boolean);
  const questions = await drawSet({ lessonId, count: 5, excludeIds: skip });

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">تدريب</span>
          <h1>{lesson.title}</h1>
          <p>خمس أسئلة من بنك الحصة، وكل سؤال بيظهر تفسيره بعد التسليم.</p>
        </div>
      </div>
      <section className="en-sec">
        <div className="en-wrap">
          {questions.length ? (
            <Practice lessonId={lessonId} courseId={id} questions={questions} />
          ) : (
            <p className="en-empty-note">لسه مفيش أسئلة في بنك الحصة دي.</p>
          )}
        </div>
      </section>
    </>
  );
}
