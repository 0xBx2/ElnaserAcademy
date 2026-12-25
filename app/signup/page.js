import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { SignupForm } from '@/components/auth/Forms';
import { EmblemMark } from '@/components/naser/Emblem';

export const metadata = { title: 'إنشاء حساب' };

export default async function SignupPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const user = await getCurrentUser();
  if (user) redirect(next || '/dashboard');

  const settings = await getSettings();

  return (
    <div className="en-auth">
      <div className="en-auth-inner">
        <EmblemMark className="en-auth-mark" />
        <h1>إنشاء حساب</h1>
        <p className="en-auth-sub">دقيقة واحدة وتقدر تبدأ.</p>

        <div className="en-auth-card">
          <SignupForm next={next} />
        </div>

        <div className="en-auth-foot">
          <span>
            عندك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a>
          </span>
        </div>

        <p className="en-auth-note">
          حساب واحد بيفتحلك دروسك وحصصك ومذكراتك وامتحاناتك بدرجاتها.
        </p>
        <p className="en-auth-brand">{settings.siteName}</p>
      </div>
    </div>
  );
}
