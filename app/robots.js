import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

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
    // مفيش هيدرز بره سياق الطلب
  }
  return 'http://localhost:3000';
}

export default async function robots() {
  const base = await resolveBase();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // لوحة التحكم وصفحات الحساب مش للفهرسة
        disallow: ['/admin', '/admin/', '/dashboard', '/parent', '/redeem', '/api/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
