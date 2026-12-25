import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { listSenders, todayKey } from '@/lib/senders';
import { addSenderAction, updateSenderAction, removeSenderAction, drainQueueAction } from '@/lib/actions/senders';
import { fmtPhone, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'بوتات الواتساب' };

export default async function AdminSendersPage({ searchParams }) {
  const params = await searchParams;
  await requireAdmin();

  const [senders, queued, sentToday, failed] = await Promise.all([
    listSenders(),
    prisma.outboundMessage.count({ where: { status: 'queued' } }),
    prisma.outboundMessage.count({ where: { status: 'sent', sentAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    prisma.outboundMessage.count({ where: { status: 'failed' } }),
  ]);
  const key = todayKey();

  return (
    <>
      <div className="admin-head">
        <div className="wrap">
          <h1>بوتات الواتساب</h1>
          <p className="muted small">
            {senders.filter((s) => s.isActive).length} بوت شغال · {num(sentToday)} رسالة اتبعتت النهاردة · {num(queued)} في الطابور · {num(failed)} فشلت
          </p>
        </div>
      </div>

      {params?.ok ? <div className="wrap"><div className="alert alert-info" style={{ marginTop: 18 }}>{params.ok === '1' ? 'تم الحفظ' : String(params.ok)}</div></div> : null}
      {params?.err ? <div className="wrap"><div className="alert alert-error" style={{ marginTop: 18 }}>{String(params.err)}</div></div> : null}

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">البوتات المربوطة</h2>
          {senders.length ? (
            <ul className="en-tlist">
              {senders.map((sender) => {
                const used = sender.dayKey === key ? sender.sentToday : 0;
                return (
                  <li className="en-trow" key={sender.id}>
                    <div>
                      <b>{sender.label}</b>
                      <p>
                        {fmtPhone(sender.phone)} · {num(used)} / {num(sender.dailyCap)} النهاردة · إجمالي {num(sender.sentTotal)}
                      </p>
                      <p className="small muted">
                        {sender.lastSentAt ? `آخر إرسال ${new Date(sender.lastSentAt).toLocaleString('ar-EG')}` : 'لسه مابعتش'}
                        {sender.lastError ? ` · آخر خطأ: ${sender.lastError}` : ''}
                      </p>
                    </div>
                    <div className="en-subform">
                      <form action={updateSenderAction}>
                        <input type="hidden" name="id" value={sender.id} />
                        <input type="hidden" name="isActive" value={sender.isActive ? '0' : '1'} />
                        <button className="btn btn-ghost btn-sm" type="submit">{sender.isActive ? 'إيقاف' : 'تشغيل'}</button>
                      </form>
                      <form action={updateSenderAction} className="en-subform">
                        <input type="hidden" name="id" value={sender.id} />
                        <input className="input" name="dailyCap" type="number" min="1" max="1000" defaultValue={sender.dailyCap} style={{ width: 96 }} aria-label="الحد اليومي" />
                        <button className="btn btn-ghost btn-sm" type="submit">حفظ الحد</button>
                      </form>
                      <form action={removeSenderAction}>
                        <input type="hidden" name="id" value={sender.id} />
                        <button className="btn btn-quiet btn-sm" type="submit">حذف</button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش بوتات مربوطة. المنصة شغالة عادي والإشعارات بتوصل جوه المنصة بس.</p>
          )}
        </div>
      </section>

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">إضافة بوت</h2>
          <form action={addSenderAction} className="card card-pad" style={{ display: 'grid', gap: 12 }}>
            <label className="field">
              <span className="label">اسم البوت</span>
              <input className="input" name="label" placeholder="بوت ١" />
            </label>
            <label className="field">
              <span className="label">رقم الواتساب</span>
              <input className="input" name="phone" required placeholder="01012345678" />
            </label>
            <label className="field">
              <span className="label">رابط الإرسال (من بوت حيدرة)</span>
              <input className="input" name="endpoint" placeholder="https://..." dir="ltr" />
            </label>
            <label className="field">
              <span className="label">مفتاح البوت (اختياري)</span>
              <input className="input" name="token" type="password" dir="ltr" />
            </label>
            <label className="field">
              <span className="label">الحد اليومي</span>
              <input className="input" name="dailyCap" type="number" min="1" max="1000" defaultValue="80" />
            </label>
            <button className="btn btn-primary" type="submit">إضافة</button>
          </form>
        </div>
      </section>

      <section className="section-tight">
        <div className="wrap">
          <h2 className="side-title">الطابور</h2>
          <p className="small muted">
            الرسائل المستنية بتتوزع على البوتات بالتساوي، ولو بوت فشل بتتعاد على بوت تاني (٣ محاولات).
          </p>
          <form action={drainQueueAction} style={{ marginTop: 12 }}>
            <button className="btn btn-primary" type="submit">شغّل الطابور دلوقتي</button>
          </form>
        </div>
      </section>
    </>
  );
}
