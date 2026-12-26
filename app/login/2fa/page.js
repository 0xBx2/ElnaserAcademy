import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/auth';
import { TwoFactorForm } from '@/components/auth/TwoFactorForm';
import { EmblemMark } from '@/components/naser/Emblem';
import { TWO_FA_COOKIE, TWO_FA_COOKIE_LEGACY, readCookie } from '@/lib/cookies';

export const metadata = { title: 'كود التحقق', robots: { index: false, follow: false } };

export default async function TwoFactorPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const jar = await cookies();
  // مفيش تذكرة = مفيش خطوة تانية مفتوحة، نرجع للدخول
  if (!readCookie(jar, TWO_FA_COOKIE, TWO_FA_COOKIE_LEGACY)) redirect('/login');

  return (
    <div className="en-auth">
      <div className="en-auth-inner">
        <EmblemMark className="en-auth-mark" />
        <h1>كود التحقق</h1>
        <p className="en-auth-sub">افتح تطبيق المصادقة واكتب الكود اللي ظاهر دلوقتي.</p>

        <div className="en-auth-card">
          <TwoFactorForm next={next} />
        </div>

        <p className="en-auth-note">
          الكود من تطبيق زي Google Authenticator أو Authy، وبيتغير كل 30 ثانية. معاك أكواد استرداد؟ اكتب واحد منهم مكان الكود.
        </p>
      </div>
    </div>
  );
}
