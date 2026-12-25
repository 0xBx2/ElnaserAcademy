import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Home from '@/components/naser/Home';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // الأستاذ مش بيشوف الصفحة العامة: على لوحة التحكم على طول
  const viewer = await getCurrentUser();
  if (viewer?.role === 'admin') redirect('/admin');

  const settings = await getSettings();

  const [subjects, teachers] = await Promise.all([
    prisma.subject.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        teachers: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
        _count: { select: { courses: true } },
      },
    }),
    prisma.teacher.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true, title: true, subject: { select: { name: true } } },
    }),
  ]);

  return (
    <>
      {settings.announcement ? (
        <div className="alert alert-info" style={{ borderRadius: 0, borderInline: 0, textAlign: 'center', fontSize: 13.5 }}>
          {settings.announcement}
        </div>
      ) : null}

      <Home settings={settings} subjects={subjects} teachers={teachers} />
    </>
  );
}
