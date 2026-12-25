import { getSettings } from '@/lib/settings';
import { fmtPhone, intlPhone } from '@/lib/format';
import { EmblemMark } from '@/components/naser/Emblem';
import { Ticket, WhatsApp } from '@/components/icons';

export const metadata = {
  title: 'تواصل',
  description: 'تواصل مع أكاديمية الناصر التعليمية — واتساب وموبايل وحسابات التواصل.',
};

const STEPS = ['حوّل قيمة الدرس على فودافون كاش أو إنستاباي.', 'ابعت صورة التحويل على واتساب.', 'استلم الكود وفعّله من صفحة التفعيل.'];

export default async function ContactPage() {
  const settings = await getSettings();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent('أهلاً، محتاج أسأل عن الدروس')}` : '';

  const rows = [
    settings.phone ? { label: 'موبايل', value: fmtPhone(settings.phone) } : null,
    settings.whatsapp ? { label: 'واتساب', value: fmtPhone(settings.whatsapp) } : null,
    settings.vodafoneCash ? { label: 'فودافون كاش', value: fmtPhone(settings.vodafoneCash) } : null,
    settings.instapay ? { label: 'إنستاباي', value: settings.instapay } : null,
    settings.facebook ? { label: 'فيسبوك', value: settings.facebook } : null,
    settings.youtube ? { label: 'يوتيوب', value: settings.youtube } : null,
    settings.telegram ? { label: 'تيليجرام', value: settings.telegram } : null,
  ].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">تواصل</span>
          <h1>محتاج تسأل عن حاجة؟</h1>
          <p>للاشتراك أو تفعيل كود أو أي مشكلة في حسابك — واتساب أسرع طريقة للرد.</p>
        </div>
      </div>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-contact">
            <div>
              <div className="en-sec-head">
                <span className="en-sec-num">01</span>
                <h2>بيانات التواصل</h2>
              </div>
              {rows.length ? (
                <ul className="en-tlist">
                  {rows.map((row) => (
                    <li className="en-trow" key={row.label}>
                      <b>{row.label}</b>
                      <span className="en-contact-val">{row.value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="en-empty-note">الأرقام لسه ما اتظبطتش. بتتضاف من لوحة التحكم &gt; الإعدادات.</p>
              )}

              {waLink ? (
                <a className="btn btn-primary" href={waLink} target="_blank" rel="noopener noreferrer" style={{ marginTop: 24 }}>
                  <WhatsApp width={18} height={18} />
                  افتح محادثة واتساب
                </a>
              ) : null}
            </div>

            <aside>
              <div className="en-sec-head">
                <span className="en-sec-num">02</span>
                <h2>الاشتراك</h2>
              </div>
              <ol className="en-tlist">
                {STEPS.map((step, i) => (
                  <li className="en-trow" key={step}>
                    <span className="en-rnum">{`0${i + 1}`}</span>
                    <p style={{ margin: 0 }}>{step}</p>
                  </li>
                ))}
              </ol>
              <a className="btn btn-ghost" href="/redeem" style={{ marginTop: 22 }}>
                <Ticket width={16} height={16} />
                تفعيل كود
              </a>
              <p className="en-contact-note">
                <EmblemMark className="en-contact-mark" />
                {settings.siteName}
              </p>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
