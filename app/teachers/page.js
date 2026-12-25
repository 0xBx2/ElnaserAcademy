import { prisma } from '@/lib/db';
import { intlPhone } from '@/lib/format';
import { EmblemMark } from '@/components/naser/Emblem';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'المدرّسون',
  description: 'مدرّسو العربية والرياضيات والإنجليزية والعلوم الشرعية في أكاديمية الناصر التعليمية.',
};

const AR = ['٠١', '٠٢', '٠٣', '٠٤', '٠٥', '٠٦', '٠٧', '٠٨', '٠٩', '١٠'];
const num = (i) => AR[i] || String(i + 1);

export default async function TeachersPage() {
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
          <p>مدرّس مسؤول عن كل مادة، من أول حصة لحد آخر امتحان.</p>
        </div>
      </div>

      <section className="en-sec">
        <div className="en-wrap">
          {subjects.length ? (
            subjects.map((subject, i) => (
              <div key={subject.id} style={{ marginBottom: 46 }}>
                <div className="en-sec-head">
                  <span className="en-sec-num">{num(i)}</span>
                  <h2>{subject.name}</h2>
                </div>
                {subject.teachers.length ? (
                  <ul className="en-tlist">
                    {subject.teachers.map((teacher) => {
                      const wa = intlPhone(teacher.whatsapp || teacher.phone || '');
                      return (
                        <li key={teacher.id} className="en-trow">
                          <div>
                            <b>{teacher.name}</b>
                            {teacher.title ? <span className="en-trole">{teacher.title}</span> : null}
                            {teacher.bio ? <p>{teacher.bio}</p> : null}
                          </div>
                          {wa ? (
                            <a className="btn btn-ghost btn-sm" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                              واتساب
                            </a>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="en-empty-note">مدرّس المادة بيتحدد قريب.</p>
                )}
              </div>
            ))
          ) : (
            <div className="empty">
              <EmblemMark className="mark-naser art" />
              <p>مفيش مواد منشورة لحد الآن.</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
