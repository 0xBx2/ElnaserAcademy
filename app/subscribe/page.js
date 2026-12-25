import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { intlPhone, fmtPhone, gradeLabel, stageLabel } from '@/lib/format';
import { mySubscriptions, PLANS } from '@/lib/subscriptions';
import { requestSubscriptionAction } from '@/lib/actions/subscribe';
import { prisma } from '@/lib/db';
import { WhatsApp } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'الاشتراك' };

const STATUS_LABEL = { pending: 'مستني الموافقة', approved: 'مفعّل', rejected: 'مرفوض', canceled: 'ملغي' };

export default async function SubscribePage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fsubscribe');

  const [settings, subjects, mine] = await Promise.all([
    getSettings(),
    prisma.subject.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { teachers: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }] } },
    }),
    mySubscriptions(user.id),
  ]);

  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const year = user.grade ? `${stageLabel(user.stage)} — ${gradeLabel(user.grade, user.stage)}` : 'لسه محددتش سنتك';

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">الاشتراك</span>
          <h1>اختار خطتك</h1>
          <p>سنتك: {year}. الاشتراك بيبدأ لما الأدمن يأكد الدفع.</p>
        </div>
      </div>

      {params?.ok ? (
        <div className="wrap">
          <div className="alert alert-info" style={{ marginTop: 20 }}>
            تم إرسال الطلب. حوّل المبلغ على فودافون كاش وابعت صورة التحويل على واتساب، وبعدها الأدمن بيفعّل الاشتراك.
          </div>
        </div>
      ) : null}
      {params?.err ? (
        <div className="wrap">
          <div className="alert alert-error" style={{ marginTop: 20 }}>{String(params.err)}</div>
        </div>
      ) : null}

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">01</span>
            <h2>طرق الاشتراك</h2>
            <p>تلات طرق: كل المواد، مادة واحدة بالشهر، أو حصة واحدة.</p>
          </div>

          <div className="en-plans">
            <form className="en-plan" action={requestSubscriptionAction}>
              <input type="hidden" name="plan" value={PLANS.full} />
              <span className="en-plan-tag">الباقة الكاملة</span>
              <h3>كل المواد</h3>
              <p>كل مواد سنتك، بكل المدرّسين، لمدة شهر.</p>
              <div className="en-plan-foot">
                <button className="btn btn-primary btn-sm" type="submit">اطلب الباقة</button>
              </div>
            </form>
          </div>

          <h3 className="en-sub-h">أو مادة واحدة</h3>
          <ul className="en-tlist">
            {subjects.map((subject) => (
              <li key={subject.id} className="en-trow en-subrow">
                <div>
                  <b>{subject.name}</b>
                  <p>{subject.teachers.map((t) => t.name).join(' · ') || 'المدرّس بيتحدد قريب'}</p>
                </div>
                <form className="en-subform" action={requestSubscriptionAction}>
                  <input type="hidden" name="plan" value={PLANS.subject} />
                  <input type="hidden" name="subjectId" value={subject.id} />
                  <div className="en-teacher-picks">
                    {subject.teachers.map((t) => (
                      <label key={t.id} className="en-pick">
                        <input type="checkbox" name="teacherIds" value={t.id} />
                        <span>{t.name}</span>
                      </label>
                    ))}
                  </div>
                  <button className="btn btn-ghost btn-sm" type="submit">اطلب المادة</button>
                </form>
              </li>
            ))}
          </ul>
          <p className="en-empty-note">حصة واحدة؟ اطلبها من صفحة الدرس نفسها.</p>
        </div>
      </section>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">02</span>
            <h2>الدفع</h2>
            <p>حوّل المبلغ، وابعت صورة التحويل على واتساب مع اسمك وسنتك.</p>
          </div>
          <ul className="en-tlist">
            {settings.vodafoneCash ? (
              <li className="en-trow"><b>فودافون كاش</b><span className="en-contact-val">{fmtPhone(settings.vodafoneCash)}</span></li>
            ) : null}
            {settings.instapay ? (
              <li className="en-trow"><b>إنستاباي</b><span className="en-contact-val">{settings.instapay}</span></li>
            ) : null}
            {settings.whatsapp || settings.phone ? (
              <li className="en-trow"><b>واتساب</b><span className="en-contact-val">{fmtPhone(settings.whatsapp || settings.phone)}</span></li>
            ) : null}
          </ul>
          {waNumber ? (
            <a className="btn btn-primary" href={`https://wa.me/${waNumber}?text=${encodeURIComponent('أهلاً، بعت طلب اشتراك وهبعت صورة التحويل')}`} target="_blank" rel="noopener noreferrer" style={{ marginTop: 22 }}>
              <WhatsApp width={18} height={18} /> ابعت صورة التحويل
            </a>
          ) : (
            <p className="en-empty-note">أرقام الدفع لسه ما اتظبطتش — بتتضاف من لوحة التحكم.</p>
          )}
        </div>
      </section>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">03</span>
            <h2>طلباتي</h2>
          </div>
          {mine.length ? (
            <ul className="en-tlist">
              {mine.map((row) => (
                <li key={row.id} className="en-trow">
                  <div>
                    <b>{row.plan === PLANS.full ? 'الباقة الكاملة' : row.subject?.name || 'حصة واحدة'}</b>
                    <p>{row.teachers.map((t) => t.teacher.name).join(' · ') || 'كل المدرّسين'}</p>
                  </div>
                  <span className={`en-status en-status-${row.status}`}>{STATUS_LABEL[row.status] || row.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="en-empty-note">مفيش طلبات لحد الآن.</p>
          )}
        </div>
      </section>
    </>
  );
}
