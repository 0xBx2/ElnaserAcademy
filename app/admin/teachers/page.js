import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth';
import { teacherCreate, teacherDelete, teacherUpdate } from '@/lib/actions/subjects';
import { Plus, Trash } from '@/components/icons';

export const metadata = { title: 'المدرّسون — لوحة الإدارة' };

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join('');
}

export default async function AdminTeachersPage({ searchParams }) {
  await requireSuperAdmin();
  const params = await searchParams;

  const [teachers, subjects] = await Promise.all([
    prisma.teacher.findMany({
      orderBy: [{ subjectId: 'asc' }, { sortOrder: 'asc' }],
      include: { subject: { select: { id: true, name: true, icon: true } }, _count: { select: { courses: true } } },
    }),
    prisma.subject.findMany({ orderBy: [{ sortOrder: 'asc' }], select: { id: true, name: true } }),
  ]);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>المدرّسون</h1>
          <p>كل مدرّس تابع لمادة واحدة. صورة المدرّس اختيارية — من غير صورة بيظهر أول حرفين من اسمه.</p>
        </div>
      </div>
      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>المدرّس</th>
                <th>المادة</th>
                <th>كورسات</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {teachers.length ? (
                teachers.map((teacher) => (
                  <tr key={teacher.id}>
                    <td>
                      <b>{teacher.name}</b>
                      {teacher.title ? <div className="small muted">{teacher.title}</div> : null}
                    </td>
                    <td className="small">{teacher.subject.icon ? `${teacher.subject.icon} ` : ''}{teacher.subject.name}</td>
                    <td className="num">{teacher._count.courses}</td>
                    <td>
                      <span className={`chip ${teacher.isActive ? 'chip-teal' : ''}`}>
                        {teacher.isActive ? 'نشط' : 'موقوف'}
                      </span>
                    </td>
                    <td>
                      <form action={teacherDelete}>
                        <input type="hidden" name="id" value={teacher.id} />
                        <button className="btn btn-quiet" type="submit" title="مسح المدرّس">
                          <Trash width={14} height={14} />
                        </button>
                      </form>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="small muted">مفيش مدرّسين لسه.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>مدرّس جديد</h2>
          <form action={teacherCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">الاسم <span className="req">*</span></span>
                <input className="input" name="name" required placeholder="اسم المدرّس" />
              </label>
              <label className="field full">
                <span className="label">المادة <span className="req">*</span></span>
                <select className="select" name="subjectId" required defaultValue="">
                  <option value="" disabled>اختار المادة</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="label">المسمى</span>
                <input className="input" name="title" placeholder="مدرّس أول" />
              </label>
              <label className="field">
                <span className="label">صورة (لينك أو اسم ملف)</span>
                <input className="input" name="photo" placeholder="لسه فاضية" dir="ltr" />
              </label>
              <label className="field">
                <span className="label">الموبايل</span>
                <input className="input" name="phone" dir="ltr" placeholder="01xxxxxxxxx" />
              </label>
              <label className="field">
                <span className="label">واتساب</span>
                <input className="input" name="whatsapp" dir="ltr" placeholder="01xxxxxxxxx" />
              </label>
              <label className="field full">
                <span className="label">نبذة</span>
                <textarea className="textarea" name="bio" placeholder="سطرين عن المدرّس" />
              </label>
              <label className="field">
                <span className="label">الترتيب</span>
                <input className="input" name="sortOrder" type="number" defaultValue="0" dir="ltr" />
              </label>
              <label className="check" style={{ marginTop: 26 }}>
                <input type="checkbox" name="isActive" defaultChecked />
                <span>نشط</span>
              </label>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                إضافة المدرّس
              </button>
            </div>
          </form>
        </div>
      </div>

      {teachers.length ? (
        <section className="panel" style={{ marginTop: 18 }}>
          <h2>تعديل مدرّس</h2>
          {teachers.map((teacher) => (
            <>
            <form key={teacher.id} action={teacherUpdate} style={{ borderTop: '1px solid var(--line)', paddingTop: 14, marginTop: 14 }}>
              <input type="hidden" name="id" value={teacher.id} />
              <div className="form-grid">
                <label className="field">
                  <span className="label">الاسم</span>
                  <input className="input" name="name" defaultValue={teacher.name} required />
                </label>
                <label className="field">
                  <span className="label">المادة</span>
                  <select className="select" name="subjectId" defaultValue={teacher.subjectId}>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>{subject.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="label">المسمى</span>
                  <input className="input" name="title" defaultValue={teacher.title || ''} />
                </label>
                <label className="field">
                  <span className="label">صورة</span>
                  <input className="input" name="photo" defaultValue={teacher.photo || ''} dir="ltr" />
                </label>
                <label className="field">
                  <span className="label">الموبايل</span>
                  <input className="input" name="phone" defaultValue={teacher.phone || ''} dir="ltr" />
                </label>
                <label className="field">
                  <span className="label">واتساب</span>
                  <input className="input" name="whatsapp" defaultValue={teacher.whatsapp || ''} dir="ltr" />
                </label>
                <label className="field full">
                  <span className="label">نبذة</span>
                  <textarea className="textarea" name="bio" defaultValue={teacher.bio || ''} />
                </label>
                <label className="field">
                  <span className="label">الترتيب</span>
                  <input className="input" name="sortOrder" type="number" defaultValue={teacher.sortOrder} dir="ltr" />
                </label>
                <label className="check" style={{ marginTop: 26 }}>
                  <input type="checkbox" name="isActive" defaultChecked={teacher.isActive} />
                  <span>نشط</span>
                </label>
              </div>
              <div className="form-actions">
                <button className="btn btn-primary" type="submit">حفظ</button>
              </div>
            </form>
            <form
              action={`/api/admin/upload?kind=teacher&teacherId=${teacher.id}&back=${encodeURIComponent('/admin/teachers')}`}
              method="post"
              encType="multipart/form-data"
              style={{ marginTop: 10 }}
            >
              <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                {teacher.photo ? (
                  <img
                    src={/^https?:/i.test(teacher.photo) ? teacher.photo : `/api/media/teacher/${teacher.id}`}
                    alt={teacher.name}
                    width={44}
                    height={44}
                    style={{ borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <span className="small muted">من غير صورة — بيظهر أول حرفين من الاسم</span>
                )}
                <input className="input" type="file" name="file" accept=".png,.jpg,.jpeg" required style={{ maxWidth: 320 }} />
                <button className="btn btn-dark" type="submit">رفع الصورة</button>
              </div>
            </form>
            </>
          ))}
        </section>
      ) : null}
    </>
  );
}
