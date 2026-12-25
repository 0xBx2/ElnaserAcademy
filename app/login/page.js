import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { LoginForm } from '@/components/auth/Forms';
import { EmblemMark } from '@/components/naser/Emblem';

export const metadata = { title: 'تسجيل الدخول' };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const user = await getCurrentUser();
  if (user) redirect(next || (user.role === 'admin' ? '/admin' : '/dashboard'));

  const settings = await getSettings();

  return (
    <div className="en-auth">
      <div className="en-auth-inner">
        <EmblemMark className="en-auth-mark" />
        <h1>تسجيل الدخول</h1>
        <p className="en-auth-sub">ادخل برقم الموبايل أو البريد الإلكتروني.</p>

        <div className="en-auth-card">
          <LoginForm next={next} />
        </div>

        <div className="en-auth-foot">
          <span>
            لسه معندكش حساب؟ <a href="/signup">اعمل حساب جديد</a>
          </span>
          <span className="small">
            ولي أمر؟ <a href="/signup/parent">اعمل حساب ولي أمر</a>
          </span>
        </div>

        <p className="en-auth-note">
          حصصك ومذكراتك ونتايج امتحاناتك محفوظة في حسابك، وبتكمل من المكان اللي وقفت فيه.
        </p>
        <p className="en-auth-brand">{settings.siteName}</p>
      </div>
    </div>
  );
}
