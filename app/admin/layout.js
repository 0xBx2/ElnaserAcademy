import { requireAdmin } from '@/lib/auth';
import { adminScope } from '@/lib/access';
import AdminSidebar from '@/components/admin/AdminSidebar';

export const metadata = {
  title: 'لوحة التحكم',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }) {
  const me = await requireAdmin();
  const scope = adminScope(me);

  return (
    <div className="admin-shell">
      <AdminSidebar scope={scope} />
      <div className="admin-main">{children}</div>
    </div>
  );
}
