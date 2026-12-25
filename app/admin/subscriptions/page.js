import { requireAdmin } from '@/lib/auth';
import { allSubscriptions, PLANS } from '@/lib/subscriptions';
import { approveSubscriptionAction, rejectSubscriptionAction } from '@/lib/actions/subscribe';
import { fmtDate, fmtPhone, gradeLabel, stageLabel } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'طلبات الاشتراك' };

const STATUS_LABEL = { pending: 'مستني الموافقة', approved: 'مفعّل', rejected: 'مرفوض', canceled: 'ملغي' };
const PLAN_LABEL = { full: 'الباقة الكاملة', subject: 'مادة شهرية', lesson: 'حصة واحدة' };

export default async function AdminSubscriptionsPage({ searchParams }) {
  const params = await searchParams;
  await requireAdmin();
  const rows = await allSubscriptions();
  const pending = rows.filter((r) => r.status === 'pending');
  const decided = rows.filter((r) => r.status !== 'pending');

  return (
    <>
      <div className="admin-head">
        <div className="wrap">
          <h1>طلبات الاشتراك</h1>
          <p className="muted small">{pending.length} طلب مستني الموافقة</p>
        </div>
      </div>

      {params?.ok ? <div className="wrap"><div className="alert alert-info" style={{ marginTop: 18 }}>{String(params.ok)}</div></div> : null}
      {params?.err ? <div className="wrap"><div className="alert alert-error" style={{ marginTop: 18 }}>{String(params.err)}</div></div> : null}

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">مستني الموافقة</h2>
          {pending.length ? (
            <ul className="en-tlist">
              {pending.map((row) => (
                <li className="en-trow" key={row.id}>
                  <div>
                    <b>{row.user.name || fmtPhone(row.user.phone)}</b>
                    <p>
                      {PLAN_LABEL[row.plan] || row.plan}
                      {row.subject ? ` · ${row.subject.name}` : ''}
                      {row.teachers.length ? ` · ${row.teachers.map((t) => t.teacher.name).join(' · ')}` : ''}
                    </p>
                    <p className="small muted">
                      {stageLabel(row.stage)} {row.grade ? `— ${gradeLabel(row.grade, row.stage)}` : ''} · {fmtPhone(row.user.phone)} · {fmtDate(row.createdAt)}
                    </p>
                  </div>
                  <div className="en-subform">
                    <form action={approveSubscriptionAction}>
                      <input type="hidden" name="id" value={row.id} />
                      <button className="btn btn-primary btn-sm" type="submit">موافقة وتفعيل</button>
                    </form>
                    <form action={rejectSubscriptionAction}>
                      <input type="hidden" name="id" value={row.id} />
                      <button className="btn btn-ghost btn-sm" type="submit">رفض</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش طلبات مستنية.</p>
          )}
        </div>
      </section>

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">تم البت فيها</h2>
          {decided.length ? (
            <ul className="en-tlist">
              {decided.map((row) => (
                <li className="en-trow" key={row.id}>
                  <div>
                    <b>{row.user.name || fmtPhone(row.user.phone)}</b>
                    <p>
                      {PLAN_LABEL[row.plan] || row.plan}
                      {row.subject ? ` · ${row.subject.name}` : ''}
                    </p>
                  </div>
                  <span className={`en-status en-status-${row.status}`}>{STATUS_LABEL[row.status] || row.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش طلبات متقررة.</p>
          )}
        </div>
      </section>
    </>
  );
}
