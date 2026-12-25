import { cookies } from 'next/headers';

/** بيمسح رسالة الفلاش بعد ما تتعرض — الرسالة بتتقرا مرة واحدة. */
export async function POST() {
  const jar = await cookies();
  jar.delete('flash_msg');
  return Response.json({ ok: true });
}
