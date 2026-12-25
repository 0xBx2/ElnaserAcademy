import { ResetPasswordForm } from '@/components/auth/EmailForms';
import { EmblemMark } from '@/components/naser/Emblem';

export const metadata = { title: 'كلمة سر جديدة', robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ searchParams }) {
  const params = await searchParams;
  const token = String(params?.token || '');

  return (
    <div className="en-auth">
      <div className="en-auth-inner">
        <EmblemMark className="en-auth-mark" />
        <h1>كلمة سر جديدة</h1>
        <p className="en-auth-sub">اختار كلمة سر جديدة لحسابك.</p>

        <div className="en-auth-card">
          {token ? (
            <ResetPasswordForm token={token} />
          ) : (
            <div className="alert alert-error">الرابط ناقص. اطلب رابط جديد من صفحة استعادة كلمة السر.</div>
          )}
        </div>

        <div className="en-auth-foot">
          <span>
            <a href="/login">تسجيل الدخول</a>
          </span>
        </div>
      </div>
    </div>
  );
}
