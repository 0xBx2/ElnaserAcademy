import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { activeEnrollments, subscribedSubjectIds } from '@/lib/access';
import { GRADES, STAGES, gradeLabel, stageLabel } from '@/lib/format';
import { GradeMark } from '@/components/naser/marks';
import { EmblemMark } from '@/components/naser/Emblem';
import { Grid } from '@/components/icons';
import { scopeStage, scopeTrack } from '@/lib/grade-scope';
import { TERMS } from '@/lib/labels';
import CourseCard from '@/components/CourseCard';
import { BookOpen } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: TERMS.course.theMany,
  description: 'دروس العربية والرياضيات والإنجليزية والعلوم الشرعية — حصص فيديو، مذكرات PDF، وامتحانات.',
};

export default async function CoursesPage({ searchParams }) {
  const params = await searchParams;
  const requested = String(params?.grade || '');
  const requestedSubject = String(params?.subject || '');
  const user = await getCurrentUser();
  if (user?.role === 'student' && !user.grade) redirect('/choose-year');
  const track = scopeTrack(user);
  const activeStage = (track && track.stage) || (STAGES.some((row) => row.value === String(params?.stage || '')) ? String(params.stage) : '');
  const pinnedGrade = Boolean(track && track.grade);
  const activeGrade = (track && track.grade) || (GRADES.some((row) => row.value === requested) ? requested : '');

  const subjects = await prisma.subject.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, name: true, nameEn: true, slug: true, icon: true },
  });
  const activeSubject = subjects.find((subject) => subject.slug === requestedSubject) || null;

  // الطالب بيشوف مواد اشتراكه بس — الأدمن والزائر بيشوفوا الكتالوج
  let scopedSubjectIds = null;
  if (user && user.role === 'student') {
    const subs = await subscribedSubjectIds(user.id);
    scopedSubjectIds = subs.full ? null : subs.ids;
  }

  const [courses, enrolled] = await Promise.all([
    prisma.course.findMany({
      where: {
        isPublished: true,
        ...(scopedSubjectIds ? { subjectId: { in: scopedSubjectIds } } : {}),
        // الكورس اللي مش محدد له صف/مرحلة بيخص الاتنين، فلازم يظهر لكل طالب
        ...(activeGrade ? { OR: [{ grade: activeGrade }, { grade: null }] } : {}),
        ...(activeStage ? { AND: [{ OR: [{ stage: activeStage }, { stage: null }] }] } : {}),
        ...(activeSubject ? { subjectId: activeSubject.id } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { lessons: true, exams: true } },
        lessons: { select: { duration: true }, orderBy: { sortOrder: 'asc' } },
        subject: { select: { name: true, slug: true, icon: true } },
      },
    }),
    user ? activeEnrollments(user.id) : Promise.resolve([]),
  ]);

  const enrolledIds = new Set(enrolled.map((row) => row.courseId));
  const totalLessons = courses.reduce((sum, course) => sum + (course._count?.lessons || 0), 0);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">{TERMS.course.theMany}</span>
          <h1>
            {activeSubject ? `${activeSubject.icon ? `${activeSubject.icon} ` : ''}${activeSubject.name}` : `كل ${TERMS.course.theMany}`}
            {activeStage ? ` — ${stageLabel(activeStage)}` : ''}
            {activeGrade ? ` / ${gradeLabel(activeGrade, activeStage)}` : ''}
          </h1>
          <p>
            كل درس فيه شرح فيديو، مذكرة PDF مع كل حصة، وامتحانات بتصحح نفسها.
          </p>

          {subjects.length ? (
            <div className="row" style={{ marginTop: 20 }}>
              <a className={`chip${activeSubject ? '' : ' chip-ember'}`} href={activeGrade ? `/courses?grade=${activeGrade}` : '/courses'}>
                كل المواد
              </a>
              {subjects.map((subject) => (
                <a
                  key={subject.id}
                  className={`chip${activeSubject?.id === subject.id ? ' chip-ember' : ''}`}
                  href={`/courses?subject=${subject.slug}${activeGrade ? `&grade=${activeGrade}` : ''}`}
                >
                  {subject.icon ? <span aria-hidden="true">{subject.icon}</span> : null}
                  {subject.name}
                </a>
              ))}
            </div>
          ) : null}

          {pinnedGrade ? null : (
          <div className="row" style={{ marginTop: 12 }}>
            <a className={`chip${activeGrade ? '' : ' chip-ember'}`} href={activeSubject ? `/courses?subject=${activeSubject.slug}` : '/courses'}>
              <Grid width={14} height={14} />
              كل الصفوف
            </a>
            {GRADES.map((row) => (
              <a
                key={row.value}
                className={`chip${activeGrade === row.value ? ' chip-ember' : ''}`}
                href={`/courses?grade=${row.value}${activeSubject ? `&subject=${activeSubject.slug}` : ''}`}
              >
                <GradeMark grade={row.value} />
                {row.label}
              </a>
            ))}
          </div>
          )}
        </div>
      </div>

      <section className="section">
        <div className="wrap">
          {courses.length ? (
            <div className="course-grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} enrolled={enrolledIds.has(course.id)} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <EmblemMark className="mark-naser art" />
              <p>
                {activeSubject && activeGrade
                  ? 'مفيش دروس منشورة للمادة والصف دول لحد الآن.'
                  : activeSubject
                    ? 'مفيش دروس منشورة في المادة دي لحد الآن.'
                    : activeGrade
                      ? 'مفيش دروس منشورة للصف ده لحد الآن.'
                      : 'مفيش دروس منشورة لحد الآن.'}
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
