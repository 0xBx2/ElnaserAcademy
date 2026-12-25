import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'المدرّسون',
  description: 'مدرّسو العربية والرياضيات والإنجليزية في أكاديمية الناصر التعليمية.',
};

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  const letters = parts.filter((part) => !/^(د\.|أ\.|dr\.?|mr\.?)$/i.test(part)).slice(0, 2);
  return letters.map((part) => part[0]).join('');
}

export default async function TeachersPage() {
  const settings = await getSettings();
  const subjects = await prisma.subject.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: {
      teachers: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
    },
  });

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">المدرّسون</span>
          <h1>مدرّسو الأكاديمية</h1>
          <p>مدرّس لكل مادة: العربية، الرياضيات، والإنجليزية — لطلاب الأزهر والمرحلة الثانوية والعامة.</p>
        </div>
      </div>

      <section className="section">
        <div className="wrap">
          {subjects.length ? (
            subjects.map((subject) => (
              <div key={subject.id} style={{ marginBottom: 34 }}>
                <h2 style={{ fontSize: 20, marginBottom: 14 }}>
                  {subject.icon ? `${subject.icon} ` : ''}
                  {subject.name}
                </h2>
                {subject.teachers.length ? (
                  <div className="course-grid">
                    {subject.teachers.map((teacher) => {
                      const wa = intlPhone(teacher.whatsapp || teacher.phone || '');
                      return (
                        <div className="card card-pad" key={teacher.id}>
                          <div className="row" style={{ gap: 12, alignItems: 'center', marginBottom: 10 }}>
                            {teacher.photo ? (
                              <img
                                src={/^https?:/i.test(teacher.photo) ? teacher.photo : `/api/media/teacher/${teacher.id}`}
                                alt={teacher.name}
                                width={48}
                                height={48}
                                style={{ borderRadius: '50%', objectFit: 'cover' }}
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                style={{
                                  width: 48,
                                  height: 48,
                                  borderRadius: '50%',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  background: 'var(--surface-2, rgba(255,255,255,0.06))',
                                  fontWeight: 700,
                                }}
                              >
                                {initials(teacher.name)}
                              </span>
                            )}
                            <div>
                              <b>{teacher.name}</b>
                              {teacher.title ? <div className="small muted">{teacher.title}</div> : null}
                            </div>
                          </div>
                          {teacher.bio ? <p className="small muted">{teacher.bio}</p> : null}
                          {wa ? (
                            <a className="btn btn-quiet btn-sm" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                              واتساب
                            </a>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="small muted">مدرّس المادة بيتحدد قريب.</p>
                )}
              </div>
            ))
          ) : (
            <p className="small muted">مفيش مواد منشورة لحد الآن.</p>
          )}
        </div>
      </section>
    </>
  );
}
