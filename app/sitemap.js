import { headers } from 'next/headers';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * أصل الموقع: BASE_URL المضبوط في البيئة هو المصدر الأول.
 * لو مش متظبط (زي تشغيل على IP وبورت)، بناخده من الطلب نفسه
 * عشان الخريطة ما تطلعش أبدًا بـ localhost.
 */
async function resolveBase() {
  const configured = String(process.env.BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') || h.get('host');
    if (host) {
      const proto = h.get('x-forwarded-proto') || 'http';
      return `${proto}://${host}`;
    }
  } catch {
    // بره سياق الطلب (توليد ثابت) مفيش هيدرز
  }
  return 'http://localhost:3000';
}

export default async function sitemap() {
  const base = await resolveBase();

  const staticPages = ['', '/courses', '/teachers', '/subscribe', '/about', '/contact'].map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.7,
  }));

  let coursePages = [];
  try {
    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      select: { id: true, createdAt: true },
    });
    coursePages = courses.map((course) => ({
      url: `${base}/courses/${course.id}`,
      lastModified: course.createdAt,
      changeFrequency: 'monthly',
      priority: 0.6,
    }));
  } catch {
    coursePages = [];
  }

  return [...staticPages, ...coursePages];
}
