import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';
import { EmblemMark } from '@/components/naser/Emblem';
import { ArrowLeft } from '@/components/icons';

export const metadata = {
  title: 'عن الأكاديمية',
  description:
    'أكاديمية الناصر التعليمية — عربي ورياضيات وإنجليزي وعلوم شرعية، ومنهج المنصة في الشرح والمذكرات والامتحانات.',
};

const METHOD = [
  ['الشرح', 'الحصة تشرح الفكرة من أولها، مش ملخص ولا مقطع مبعتر.'],
  ['المذكرة', 'مذكرة PDF مع كل حصة، تنزّلها وتذاكر منها في أي وقت.'],
  ['الامتحان', 'امتحان بعد كل جزء، والدرجة بتظهر فور التسليم.'],
];

const FAQ = [
  ['إزاي أفعّل كود الاشتراك؟', 'سجّل حساب جديد أو ادخل على حسابك، افتح صفحة «تفعيل الكود»، اكتب الكود اللي وصلك، والدرس بيفتح على طول.'],
  ['الكود بيشتغل على أكتر من حساب؟', 'الكود بيتفعّل على حساب واحد. لو عندك أكتر من طالب في البيت، كل واحد محتاج كود وحساب لوحده.'],
  ['الدرس بيفضل مفتوح لحد امتى؟', 'على حسب مدة الاشتراك المحدّدة مع الكود. لو الكود من غير مدة، الدرس بيفضل مفتوح في حسابك.'],
  ['أقدر أحمّل المذكرات؟', 'أيوه، كل مذكرة PDF بتفتح وتتحمّل من صفحة الحصة طول ما اشتراكك ساري.'],
  ['نسيت كلمة السر، أعمل إيه؟', 'كلّم الأكاديمية على واتساب وهنظبطلك الدخول لحسابك.'],
  ['في دفع بالفيزا أو الكارت؟', 'حاليًا الدفع بفودافون كاش أو إنستاباي، وبعدها بتستلم كود الاشتراك. مفيش دفع بكارت على الموقع.'],
];

export default async function AboutPage() {
  const settings = await getSettings();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent('أهلاً، عايز أعرف أكتر عن الأكاديمية')}` : '';

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">عن الأكاديمية</span>
          <h1>{settings.siteName}</h1>
          <p>{settings.tagline}</p>
        </div>
      </div>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-statement">
            <EmblemMark className="en-statement-mark" />
            <p>{settings.aboutText}</p>
          </div>
        </div>
      </section>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">01</span>
            <h2>طريقة الشغل</h2>
            <p>تلات حاجات بس، وكل واحدة ليها مكانها في الدرس.</p>
          </div>
          <div className="en-steps">
            {METHOD.map(([title, body], i) => (
              <div className="en-step" key={title}>
                <span className="en-stepnum">{`0${i + 1}`}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">02</span>
            <h2>أسئلة متكررة</h2>
          </div>
          <div className="en-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="en-end">
        <div className="en-wrap">
          <h2>عندك سؤال مش هنا؟</h2>
          <p>كلّمنا على واتساب وهنرد عليك في أسرع وقت.</p>
          <div className="en-actions">
            <a className="btn btn-primary" href="/courses">
              تصفح الدروس
              <ArrowLeft />
            </a>
            {waLink ? (
              <a className="btn btn-ghost" href={waLink} target="_blank" rel="noopener">
                اسأل على واتساب
              </a>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
