import { requireAdmin } from '@/lib/auth';
import { adminScope } from '@/lib/access';
import AdminSidebar from '@/components/admin/AdminSidebar';
import { readFlash } from '@/lib/flash';

export const metadata = {
  title: 'لوحة التحكم',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }) {
  const me = await requireAdmin();
  const scope = adminScope(me);
  const flash = await readFlash();

  return (
    <div className="admin-shell">
      <AdminSidebar scope={scope} />
      <div className="admin-main">
        {flash ? (
          <p className={flash.kind === 'err' ? 'form-err' : 'form-ok'} style={{ marginBottom: 14 }}>
            {flash.message}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
