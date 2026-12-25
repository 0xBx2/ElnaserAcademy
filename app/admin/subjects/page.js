import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth';
import { subjectCreate, subjectDelete, subjectUpdate } from '@/lib/actions/subjects';
import { num } from '@/lib/format';
import { Plus, Trash } from '@/components/icons';

export const metadata = { title: 'المواد — لوحة الإدارة' };

const COLORS = [
  { value: 'violet', label: 'بنفسجي' },
  { value: 'blue', label: 'أزرق' },
  { value: 'cyan', label: 'سماوي' },
  { value: 'gold', label: 'ذهبي' },
];

export default async function AdminSubjectsPage({ searchParams }) {
  await requireSuperAdmin();
  const params = await searchParams;

  const subjects = await prisma.subject.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: {
      teachers: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
      _count: { select: { courses: true } },
    },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>المواد</h1>
          <p>كل مادة ليها مدرّسوها وكورساتها. الصف بيتحدد في الكورس نفسه، فالمادة الواحدة بتخدم الصفوف كلها.</p>
        </div>
      </div>
      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>المادة</th>
                <th>الرابط</th>
                <th>مدرّسين</th>
                <th>كورسات</th>
                <th>الترتيب</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {subjects.length ? (
                subjects.map((subject) => (
                  <tr key={subject.id}>
                    <td>
                      <b>{subject.icon ? `${subject.icon} ` : ''}{subject.name}</b>
                      {subject.nameEn ? <div className="small muted">{subject.nameEn}</div> : null}
                    </td>
                    <td className="small mono" dir="ltr">{subject.slug}</td>
                    <td className="num">{num(subject.teachers.length)}</td>
                    <td className="num">{num(subject._count.courses)}</td>
                    <td className="num">{subject.sortOrder}</td>
                    <td>
                      <span className={`chip ${subject.isPublished ? 'chip-teal' : ''}`}>
                        {subject.isPublished ? 'ظاهرة' : 'مخفية'}
                      </span>
                    </td>
                    <td>
                      <form action={subjectDelete}>
                        <input type="hidden" name="id" value={subject.id} />
                        <button className="btn btn-quiet" type="submit" title="مسح المادة">
                          <Trash width={14} height={14} />
                        </button>
                      </form>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="small muted">مفيش مواد لسه.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>مادة جديدة</h2>
          <form action={subjectCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">اسم المادة <span className="req">*</span></span>
                <input className="input" name="name" required placeholder="اللغة العربية" />
              </label>
              <label className="field">
                <span className="label">الاسم بالإنجليزي</span>
                <input className="input" name="nameEn" placeholder="Arabic" dir="ltr" />
              </label>
              <label className="field">
                <span className="label">أيقونة (إيموجي)</span>
                <input className="input" name="icon" placeholder="📖" />
              </label>
              <label className="field">
                <span className="label">اللون</span>
                <select className="select" name="color" defaultValue="violet">
                  {COLORS.map((color) => (
                    <option key={color.value} value={color.value}>{color.label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="label">الترتيب</span>
                <input className="input" name="sortOrder" type="number" defaultValue="0" dir="ltr" />
              </label>
              <label className="field full">
                <span className="label">وصف قصير</span>
                <input className="input" name="description" placeholder="سطر بيظهر تحت اسم المادة" />
              </label>
              <label className="check">
                <input type="checkbox" name="isPublished" defaultChecked />
                <span>إظهار المادة على الموقع</span>
              </label>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                إضافة المادة
              </button>
            </div>
          </form>
        </div>
      </div>

      {subjects.length ? (
        <section className="panel" style={{ marginTop: 18 }}>
          <h2>تعديل مادة</h2>
          {subjects.map((subject) => (
            <form key={subject.id} action={subjectUpdate} style={{ borderTop: '1px solid var(--line)', paddingTop: 14, marginTop: 14 }}>
              <input type="hidden" name="id" value={subject.id} />
              <div className="form-grid">
                <label className="field">
                  <span className="label">الاسم</span>
                  <input className="input" name="name" defaultValue={subject.name} required />
                </label>
                <label className="field">
                  <span className="label">بالإنجليزي</span>
                  <input className="input" name="nameEn" defaultValue={subject.nameEn || ''} dir="ltr" />
                </label>
                <label className="field">
                  <span className="label">أيقونة</span>
                  <input className="input" name="icon" defaultValue={subject.icon || ''} />
                </label>
                <label className="field">
                  <span className="label">اللون</span>
                  <select className="select" name="color" defaultValue={subject.color}>
                    {COLORS.map((color) => (
                      <option key={color.value} value={color.value}>{color.label}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="label">الترتيب</span>
                  <input className="input" name="sortOrder" type="number" defaultValue={subject.sortOrder} dir="ltr" />
                </label>
                <label className="field">
                  <span className="label">وصف</span>
                  <input className="input" name="description" defaultValue={subject.description || ''} />
                </label>
                <label className="check" style={{ marginTop: 26 }}>
                  <input type="checkbox" name="isPublished" defaultChecked={subject.isPublished} />
                  <span>ظاهرة</span>
                </label>
              </div>
              <div className="form-actions">
                <button className="btn btn-primary" type="submit">حفظ</button>
              </div>
            </form>
          ))}
        </section>
      ) : null}
    </>
  );
}
