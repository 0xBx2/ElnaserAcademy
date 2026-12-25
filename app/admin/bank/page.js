import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { listQuestions, countByLesson, DIFFICULTY } from '@/lib/bank';
import { addBankQuestionAction, removeBankQuestionAction, generateExamAction } from '@/lib/actions/bank';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'بنك الأسئلة' };

export default async function AdminBankPage({ searchParams }) {
  const params = await searchParams;
  await requireAdmin();

  const lessons = await prisma.lesson.findMany({
    orderBy: [{ courseId: 'asc' }, { sortOrder: 'asc' }],
    select: { id: true, title: true, courseId: true, course: { select: { title: true } } },
  });
  const counts = await countByLesson(lessons.map((l) => l.id));
  const selectedId = String(params?.lesson || '') || lessons[0]?.id || '';
  const selected = lessons.find((l) => l.id === selectedId) || null;
  const questions = selected ? await listQuestions(selected.id, { includeInactive: true }) : [];

  return (
    <>
      <div className="admin-head">
        <div className="wrap">
          <h1>بنك الأسئلة</h1>
          <p className="muted small">الأسئلة بتتخزن على الحصة، والطالب بيتدرب عليها، والامتحانات بتتولّد منها.</p>
        </div>
      </div>

      {params?.ok ? <div className="wrap"><div className="alert alert-info" style={{ marginTop: 18 }}>{params.ok === '1' ? 'تم الحفظ' : String(params.ok)}</div></div> : null}
      {params?.err ? <div className="wrap"><div className="alert alert-error" style={{ marginTop: 18 }}>{String(params.err)}</div></div> : null}

      <section className="section-tight">
        <div className="wrap">
          <form method="get" className="card card-pad" style={{ display: 'grid', gap: 10 }}>
            <label className="field">
              <span className="label">اختار الحصة</span>
              <select className="select" name="lesson" defaultValue={selectedId}>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.course?.title} — {lesson.title} ({counts.get(lesson.id) || 0})
                  </option>
                ))}
              </select>
            </label>
            <button className="btn btn-ghost" type="submit">اعرض أسئلة الحصة</button>
          </form>
        </div>
      </section>

      {selected ? (
        <>
          <section className="section-tight">
            <div className="wrap">
              <h2 className="side-title">أسئلة «{selected.title}» ({questions.filter((q) => q.isActive).length})</h2>
              {questions.length ? (
                <ul className="en-tlist">
                  {questions.map((q) => (
                    <li className="en-trow" key={q.id}>
                      <div style={{ flex: 1 }}>
                        <b>{q.text}</b>
                        <p className="small muted">
                          الصح: {q.options[q.correctIndex]} · {DIFFICULTY.find((d) => d.value === q.difficulty)?.label || q.difficulty}
                          {q.isActive ? '' : ' · محذوف'}
                        </p>
                        {q.explanation ? <p className="small muted">التفسير: {q.explanation}</p> : null}
                      </div>
                      {q.isActive ? (
                        <form action={removeBankQuestionAction}>
                          <input type="hidden" name="id" value={q.id} />
                          <input type="hidden" name="lessonId" value={selected.id} />
                          <button className="btn btn-quiet btn-sm" type="submit">حذف</button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="en-empty-note">مفيش أسئلة في الحصة دي لسه.</p>
              )}
            </div>
          </section>

          <section className="section-tight">
            <div className="wrap">
              <h2 className="side-title">إضافة سؤال</h2>
              <form action={addBankQuestionAction} className="card card-pad" style={{ display: 'grid', gap: 10 }}>
                <input type="hidden" name="lessonId" value={selected.id} />
                <label className="field">
                  <span className="label">نص السؤال</span>
                  <textarea className="input" name="text" rows={2} required />
                </label>
                {[1, 2, 3, 4].map((n) => (
                  <label className="field" key={n}>
                    <span className="label">الاختيار {n}</span>
                    <input className="input" name={`option${n}`} />
                  </label>
                ))}
                <label className="field">
                  <span className="label">الإجابة الصح (رقم الاختيار)</span>
                  <select className="select" name="correctIndex" defaultValue="0">
                    <option value="0">الاختيار 1</option>
                    <option value="1">الاختيار 2</option>
                    <option value="2">الاختيار 3</option>
                    <option value="3">الاختيار 4</option>
                  </select>
                </label>
                <label className="field">
                  <span className="label">التفسير (بيظهر بعد الإجابة)</span>
                  <textarea className="input" name="explanation" rows={2} />
                </label>
                <label className="field">
                  <span className="label">الصعوبة</span>
                  <select className="select" name="difficulty" defaultValue="medium">
                    {DIFFICULTY.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </label>
                <button className="btn btn-primary" type="submit">أضف السؤال</button>
              </form>
            </div>
          </section>

          <section className="section-tight">
            <div className="wrap">
              <h2 className="side-title">توليد امتحان من البنك</h2>
              <form action={generateExamAction} className="card card-pad" style={{ display: 'grid', gap: 10 }}>
                <input type="hidden" name="lessonId" value={selected.id} />
                <input type="hidden" name="courseId" value={selected.courseId} />
                <label className="field">
                  <span className="label">عنوان الامتحان</span>
                  <input className="input" name="title" defaultValue={`امتحان ${selected.title}`} />
                </label>
                <label className="field">
                  <span className="label">عدد الأسئلة</span>
                  <input className="input" name="count" type="number" min="1" max="50" defaultValue="10" />
                </label>
                <label className="field">
                  <span className="label">المدة (دقايق)</span>
                  <input className="input" name="durationMinutes" type="number" min="1" max="180" defaultValue="20" />
                </label>
                <button className="btn btn-primary" type="submit">ولّد الامتحان</button>
                <p className="small muted" style={{ margin: 0 }}>بيتولد كمسودة — تنشره من صفحة الامتحانات.</p>
              </form>
            </div>
          </section>
        </>
      ) : (
        <section className="section-tight"><div className="wrap"><p className="en-empty-note">مفيش حصص لسه.</p></div></section>
      )}
    </>
  );
}
