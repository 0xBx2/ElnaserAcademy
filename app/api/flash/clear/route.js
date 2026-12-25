import { cookies } from 'next/headers';

/**
 * بيمسح رسالة الفلاش بعد ما تتعرض، وبس لو لسه نفس الرسالة اللي اتعرضت —
 * عشان إجراء جديد بيكتب رسالة جديدة في نفس اللحظة ما تتمسحش.
 */
export async function POST(request) {
  const jar = await cookies();
  const current = jar.get('flash_msg')?.value;
  if (!current) return Response.json({ ok: true, cleared: false });

  let sent = 0;
  try {
    const body = await request.json();
    sent = Number(body?.ts || 0);
  } catch {
    sent = 0;
  }

  let shown = 0;
  try {
    shown = Number(JSON.parse(decodeURIComponent(current)).ts || 0);
  } catch {
    shown = 0;
  }

  if (sent && shown && sent !== shown) return Response.json({ ok: true, cleared: false });
  jar.delete('flash_msg');
  return Response.json({ ok: true, cleared: true });
}
