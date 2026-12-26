import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { adminScope } from '@/lib/access';
import { courseCreate } from '@/lib/actions/admin-content';
import { GRADES, STAGES, gradeLabel, money, num, stageLabel } from '@/lib/format';
import { BookOpen, Pencil, Plus } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminCoursesPage({ searchParams }) {
  const params = await searchParams;
  const me = await requireAdmin();
  const scope = adminScope(me);
  const subjectFilter = scope.level === 'subject' ? { subjectId: scope.subjectId || '__none__' } : {};

  const [courses, subjects] = await Promise.all([
    prisma.course.findMany({
      where: subjectFilter,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { lessons: true, exams: true, enrollments: true } },
        subject: { select: { name: true, icon: true } },
        teacher: { select: { name: true } },
      },
    }),
    prisma.subject.findMany({
      where: scope.level === 'subject' ? { id: scope.subjectId || '__none__' } : {},
      orderBy: [{ sortOrder: 'asc' }],
      select: { id: true, name: true, teachers: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, subjectId: true } } },
    }),
  ]);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الدروس</h1>
          <p>كل درس بيتبني على صف، وممكن تحدد له مسار اختياري.</p>
        </div>
      </div>

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الدرس</th>
                <th>المادة</th>
                <th>الصف</th>
                <th>حصص</th>
                <th>امتحانات</th>
                <th>طلاب</th>
                <th>السعر</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {courses.length ? (
                courses.map((course) => (
                  <tr key={course.id}>
                    <td>
                      <a href={`/admin/courses/${course.id}`} style={{ fontWeight: 600 }}>
                        {course.title}
                      </a>
                      {course.teacher ? <div className="small muted">المدرّس: {course.teacher.name}</div> : null}
                      {course.track ? <div className="small muted">{course.track}</div> : null}
                    </td>
                    <td className="small">
                      {course.subject ? `${course.subject.icon ? `${course.subject.icon} ` : ''}${course.subject.name}` : '—'}
                    </td>
                    <td className="small">
                      {course.stage ? `${stageLabel(course.stage)} · ` : ''}
                      {course.grade ? gradeLabel(course.grade, course.stage) : '—'}
                    </td>
                    <td className="num">{course._count.lessons}</td>
                    <td className="num">{course._count.exams}</td>
                    <td className="num">{course._count.enrollments}</td>
                    <td className="num">{course.price ? num(course.price) : '—'}</td>
                    <td>
                      <span className={`chip ${course.isPublished ? 'chip-teal' : ''}`}>
                        {course.isPublished ? 'منشور' : 'مسودّة'}
                      </span>
                    </td>
                    <td>
                      <div className="actions">
                        <a className="btn btn-quiet" href={`/admin/courses/${course.id}`}>
                          <Pencil width={14} height={14} />
                          تعديل
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="small muted">
                    مفيش دروس لسه.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>درس جديد</h2>
          <p>اكتب الأساسيات، وبعدها تضيف الحصص والامتحانات من صفحة الدرس.</p>

          <form action={courseCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">
                  اسم الدرس <span className="req">*</span>
                </span>
                <input className="input" name="title" required placeholder="اللغة العربية — الصف الأول الثانوي — الترم الأول" />
              </label>

              <label className="field">
                <span className="label">المادة</span>
                <select className="select" name="subjectId" defaultValue="">
                  <option value="">بدون مادة</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="label">المدرّس (اختياري)</span>
                <select className="select" name="teacherId" defaultValue="">
                  <option value="">بدون مدرّس</option>
                  {subjects.flatMap((subject) => subject.teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>{teacher.name} — {subject.name}</option>
                  )))}
                </select>
              </label>

              <label className="field">
                <span className="label">المرحلة</span>
                <select className="select" name="stage" defaultValue="">
                  <option value="">المرحلتين</option>
                  {STAGES.map((stage) => (
                    <option key={stage.value} value={stage.value}>{stage.label}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="label">الصف</span>
                <select className="select" name="grade" defaultValue="2">
                  {GRADES.map((grade) => (
                    <option key={grade.value} value={grade.value}>
                      {grade.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="label">المسار (اختياري)</span>
                <input className="input" name="track" placeholder="مسار الهندسة وعلوم الحاسبات" />
              </label>

              <label className="field full">
                <span className="label">وصف قصير</span>
                <input className="input" name="subtitle" placeholder="سطر واحد بيظهر تحت اسم الدرس" />
              </label>

              <label className="field full">
                <span className="label">وصف الدرس</span>
                <textarea className="textarea" name="description" placeholder="الدرس بيغطي إيه، ولمين؟" />
              </label>

              <label className="field">
                <span className="label">السعر (ج.م)</span>
                <input className="input" name="price" type="number" min="0" step="50" defaultValue="0" dir="ltr" />
                <span className="hint">0 = مجاني</span>
              </label>

              <label className="field">
                <span className="label">لون الدرس</span>
                <select className="select" name="accent" defaultValue="blue">
                  <option value="blue">أزرق</option>
                  <option value="cyan">سماوي</option>
                  <option value="gold">ذهبي</option>
                  <option value="violet">بنفسجي</option>
                </select>
              </label>

              <label className="field">
                <span className="label">الترتيب</span>
                <input className="input" name="sortOrder" type="number" defaultValue="0" dir="ltr" />
              </label>

              <label className="check" style={{ marginTop: 26 }}>
                <input type="checkbox" name="isPublished" />
                <span>نشر الدرس على الموقع</span>
              </label>
            </div>

            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                إنشاء الدرس
              </button>
              <a className="btn btn-quiet" href="/admin/courses">
                إلغاء
              </a>
            </div>
          </form>
        </div>
      </div>

      {courses.length ? (
        <p className="small muted" style={{ marginTop: 16 }}>
          <BookOpen width={14} height={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> إجمالي{' '}
          {num(courses.length)} درس · {num(courses.reduce((sum, course) => sum + course._count.lessons, 0))} حصة.
        </p>
      ) : null}
    </>
  );
}
