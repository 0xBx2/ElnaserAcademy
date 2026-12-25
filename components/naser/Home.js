import { EmblemMark } from './Emblem';
import { ArrowLeft } from '@/components/icons';

/** شبكة نجوم ثمانية — خلفية هندسية بدل الأشكال اللي كانت قبل كده. */
export function StarGrid({ className = 'en-pattern' }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="en-star-grid" width="72" height="72" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="18" y="18" width="36" height="36" />
            <rect x="18" y="18" width="36" height="36" transform="rotate(45 36 36)" />
            <circle cx="36" cy="36" r="3" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#en-star-grid)" />
    </svg>
  );
}

const AR = ['٠١', '٠٢', '٠٣', '٠٤', '٠٥', '٠٦', '٠٧', '٠٨', '٠٩', '١٠'];
const num = (i) => AR[i] || String(i + 1);

function splitTitle(title) {
  const raw = String(title || '').trim();
  const idx = raw.search(/[،,.]/);
  if (idx === -1 || idx >= raw.length - 1) return { first: raw, second: '' };
  return { first: raw.slice(0, idx).trim(), second: raw.slice(idx + 1).trim() };
}

export default function Home({ settings, subjects, teachers }) {
  const { first, second } = splitTitle(settings.heroTitle);
  const waNumber = String(settings.whatsapp || settings.phone || '').replace(/\D/g, '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً ${settings.siteName}، عايز أسأل عن الدروس`)}`
    : '';

  return (
    <>
      {/* ---------- الواجهة: علامة في النص، مفيش صورة مدرّس ولا تقسيم يمين/شمال ---------- */}
      <section className="en-mast">
        <StarGrid />
        <div className="en-wrap">
          <EmblemMark className="en-emblem" />
          <p className="en-kicker">{settings.teacherTitle}</p>
          <h1 className="en-display">
            {first}
            {second ? <em>{second}</em> : null}
          </h1>
          <p className="en-lead">{settings.heroLead}</p>
          <div className="en-actions">
            <a className="btn btn-primary" href="/courses">
              تصفح الدروس
              <ArrowLeft />
            </a>
            <a className="btn btn-ghost" href="/redeem">
              عندي كود اشتراك
            </a>
          </div>
          <ul className="en-stats">
            <li>
              <b>{subjects.length || 4}</b>
              <span>مواد أساسية</span>
            </li>
            <li>
              <b>{teachers.length || 5}</b>
              <span>مدرّس لكل مادة</span>
            </li>
            <li>
              <b>PDF</b>
              <span>مذكرة مع كل حصة</span>
            </li>
          </ul>
        </div>
      </section>

      {/* ---------- المواد: سجل مرقّم، مش كروت ---------- */}
      {subjects.length ? (
        <section className="en-sec" id="subjects">
          <div className="en-wrap">
            <div className="en-sec-head">
              <span className="en-sec-num">01</span>
              <h2>المواد</h2>
              <p>كل مادة ليها مدرّسها وكورساتها: حصص فيديو، مذكرة PDF، وامتحان بعد كل جزء.</p>
            </div>
            <ol className="en-register">
              {subjects.map((subject, i) => (
                <li key={subject.id}>
                  <a href={`/courses?subject=${subject.slug}`}>
                    <span className="en-rnum">{num(i)}</span>
                    <div>
                      <h3>{subject.name}</h3>
                      <p className="en-rsub">
                        {subject.teachers.map((t) => t.name).join(' · ') || 'المدرّس بيتحدد قريب'}
                      </p>
                    </div>
                    <span className="en-rcount">{subject._count.courses} كورس</span>
                    <span className="en-rarrow">
                      <ArrowLeft width={18} height={18} />
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {/* ---------- طريقة الشغل: تلات خطوات بخط فاصل، مفيش كروت ---------- */}
      <section className="en-sec">
        <div className="en-wrap">
          <div className="en-sec-head">
            <span className="en-sec-num">02</span>
            <h2>إزاي تبدأ</h2>
            <p>من غير تعقيد: تختار مادتك، تفتح الحصة، وتسلّم الامتحان وتشوف درجتك.</p>
          </div>
          <div className="en-steps">
            <div className="en-step">
              <span className="en-stepnum">الخطوة ٠١</span>
              <h3>اختار المادة</h3>
              <p>عربي، رياضيات، إنجليزي، أو العلوم الشرعية — ولكل مادة كورساتها مرتبة على المنهج.</p>
            </div>
            <div className="en-step">
              <span className="en-stepnum">الخطوة ٠٢</span>
              <h3>افتح الحصة</h3>
              <p>فيديو الحصة مع مذكرة PDF تنزّلها وتذاكر منها في أي وقت.</p>
            </div>
            <div className="en-step">
              <span className="en-stepnum">الخطوة ٠٣</span>
              <h3>امتحن واتصحّح</h3>
              <p>امتحان بعد كل جزء، والدرجة بتظهرلك فور التسليم.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- الاقتباس ---------- */}
      <section className="en-quote">
        <div className="en-wrap">
          <blockquote>{settings.quote || 'التعليم اللي بيبني الفهم، مش الحفظ.'}</blockquote>
          <cite>{settings.siteName}</cite>
        </div>
      </section>

      {/* ---------- المدرّسون: أسماء بس ---------- */}
      {teachers.length ? (
        <section className="en-sec">
          <div className="en-wrap">
            <div className="en-sec-head">
              <span className="en-sec-num">03</span>
              <h2>المدرّسون</h2>
              <p>مدرّس مسؤول عن مادته، من أول حصة لحد آخر امتحان.</p>
            </div>
            <div className="en-teachers">
              {teachers.map((t) => (
                <div className="en-teacher" key={t.id}>
                  <b>{t.name}</b>
                  <span>{t.subject?.name || ''}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------- الخاتمة ---------- */}
      <section className="en-end">
        <div className="en-wrap">
          <h2>ابدأ من المادة اللي محتاجها</h2>
          <p>الحصص والمذكرات والامتحانات كلها في حساب واحد، وتقدر تسأل على واتساب في أي وقت.</p>
          <div className="en-actions">
            <a className="btn btn-primary" href="/courses">
              كل الدروس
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
