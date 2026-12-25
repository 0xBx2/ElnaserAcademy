import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { intlPhone } from '@/lib/format';
import Hero from '@/components/landing/Hero';
import { HowItWorks, ExamShowcase, FeatureGrid } from '@/components/landing/Sections';
import { About, Faq, CtaBand } from '@/components/landing/Story';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // الأستاذ مش بيشوف الصفحة العامة: على لوحة التحكم على طول
  const viewer = await getCurrentUser();
  if (viewer?.role === 'admin') redirect('/admin');

  const settings = await getSettings();

  const subjects = await prisma.subject.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: {
      teachers: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
      _count: { select: { courses: true } },
    },
  });

  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً أستاذ ${settings.teacherName}، عايز أسأل عن الدروس`)}`
    : '';

  return (
    <>
      {settings.announcement ? (
        <div className="alert alert-info" style={{ borderRadius: 0, borderInline: 0, textAlign: 'center', fontSize: 13.5 }}>
          {settings.announcement}
        </div>
      ) : null}

      <Hero settings={settings} />
      <FeatureGrid />

      {subjects.length ? (
        <section className="section section-tight" id="subjects">
          <div className="wrap">
            <div className="section-head">
              <div>
                <span className="eyebrow">المواد</span>
                <h2 className="section-title">اختار المادة</h2>
                <p className="section-sub">كل مادة ليها مدرّسها وكورساتها، وكل كورس فيه حصص ومذكرات وامتحانات.</p>
              </div>
              <a className="btn btn-ghost" href="/courses">
                كل الدروس
              </a>
            </div>

            <div className="course-grid">
              {subjects.map((subject) => (
                <a
                  key={subject.id}
                  className="card card-pad"
                  href={`/courses?subject=${subject.slug}`}
                  style={{ textDecoration: 'none', display: 'block' }}
                >
                  <span className="eyebrow">
                    {subject.icon ? `${subject.icon} ` : ''}
                    {subject.nameEn || ''}
                  </span>
                  <h3 style={{ margin: '6px 0 4px' }}>{subject.name}</h3>
                  <p className="small muted" style={{ margin: 0 }}>
                    {subject.teachers.map((teacher) => teacher.name).join(' · ') || 'المدرّس بيتحدد قريب'}
                  </p>
                  <p className="small muted" style={{ margin: '4px 0 0' }}>
                    {subject._count.courses} كورس
                  </p>
                </a>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <HowItWorks settings={settings} waLink={waLink} />
      <ExamShowcase />
      <About settings={settings} waLink={waLink} />
      <Faq />
      <CtaBand settings={settings} waLink={waLink} />
    </>
  );
}
