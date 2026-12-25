import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { listBroadcasts, audienceCount, TARGETS, AUTOMATIC } from '@/lib/broadcasts';
import { createBroadcastAction } from '@/lib/actions/broadcasts';
import { GRADES, STAGES, gradeLabel, stageLabel, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'الرسائل والبث' };

export default async function AdminBroadcastsPage({ searchParams }) {
  const params = await searchParams;
  await requireAdmin();

  const [subjects, rows, allCount, subCount] = await Promise.all([
    prisma.subject.findMany({ where: { isPublished: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } }),
    listBroadcasts(),
    audienceCount({ target: 'all' }),
    audienceCount({ target: 'subscribers' }),
  ]);

  return (
    <>
      <div className="admin-head">
        <div className="wrap">
          <h1>الرسائل والبث</h1>
          <p className="muted small">
            {num(allCount)} طالب مسجل · {num(subCount)} مشترك · الرسالة بتوصل جوه المنصة دايمًا، وواتساب لو فيه بوت مربوط
          </p>
        </div>
      </div>

      {params?.ok ? <div className="wrap"><div className="alert alert-info" style={{ marginTop: 18 }}>{String(params.ok)}</div></div> : null}
      {params?.err ? <div className="wrap"><div className="alert alert-error" style={{ marginTop: 18 }}>{String(params.err)}</div></div> : null}

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">رسالة جديدة</h2>
          <form action={createBroadcastAction} className="card card-pad" style={{ display: 'grid', gap: 12 }}>
            <label className="field">
              <span className="label">العنوان</span>
              <input className="input" name="title" required placeholder="تذكير بامتحان الشهر" />
            </label>
            <label className="field">
              <span className="label">النص</span>
              <textarea className="input" name="body" rows={4} required placeholder="اكتب الرسالة اللي هتوصل للطلاب" />
            </label>
            <label className="field">
              <span className="label">المستلمين</span>
              <select className="select" name="target" defaultValue="all">
                {TARGETS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">القيمة (لو اخترت مرحلة/سنة/مادة)</span>
              <select className="select" name="targetValue" defaultValue="">
                <option value="">—</option>
                <optgroup label="مرحلة">
                  {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </optgroup>
                <optgroup label="سنة">
                  {GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                </optgroup>
                <optgroup label="مادة">
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select>
            </label>
            <label className="field">
              <span className="label">وقت الإرسال (فاضي = دلوقتي)</span>
              <input className="input" name="scheduledAt" type="datetime-local" />
            </label>
            <button className="btn btn-primary" type="submit">ابعت الرسالة</button>
            <p className="small muted" style={{ margin: 0 }}>
              بتروح لقائمة الطابور، ولو مفيش بوت واتساب مربوط بتوصل كإشعار جوه المنصة بس.
            </p>
          </form>
        </div>
      </section>

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">التذكيرات التلقائية</h2>
          <ul className="en-tlist">
            {AUTOMATIC.map((item) => (
              <li className="en-trow" key={item.key}>
                <div>
                  <b>{item.label}</b>
                  <p>{item.note}</p>
                </div>
                <span className="en-status en-status-approved">شغال</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">الرسائل السابقة</h2>
          {rows.length ? (
            <ul className="en-tlist">
              {rows.map((row) => (
                <li className="en-trow" key={row.id}>
                  <div>
                    <b>{row.title}</b>
                    <p>{row.body.slice(0, 90)}{row.body.length > 90 ? '…' : ''}</p>
                    <p className="small muted">
                      {TARGETS.find((t) => t.value === row.target)?.label || row.target}
                      {row.targetValue ? ` · ${row.targetValue}` : ''} · {num(row.recipients)} مستلم ·{' '}
                      {new Date(row.createdAt).toLocaleString('ar-EG')}
                    </p>
                  </div>
                  <span className="en-status">
                    اتبعت {num(row.stats.sent)} · مستني {num(row.stats.queued)}{row.stats.failed ? ` · فشل ${num(row.stats.failed)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش رسائل لسه.</p>
          )}
        </div>
      </section>
    </>
  );
}
