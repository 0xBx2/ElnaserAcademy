import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

/**
 * رسالة نجاح/خطأ بتعيش لحد ما الصفحة اللي بعدها تترندر.
 * بتتحفظ في كوكي قصير العمر بدل ما نعتمد على إن الكلاينت هيمشي على
 * redirect بالـ?ok: لو الراوتر عمل تحديث للصفحة الرسالة مش بتضيع.
 */
const NAME = 'flash_msg';
const TTL_MS = 15000;

export async function setFlash(message, kind = 'ok') {
  if (!message) return;
  const jar = await cookies();
  const payload = encodeURIComponent(JSON.stringify({ message, kind, ts: Date.now() }));
  jar.set(NAME, payload, { path: '/', maxAge: 60, sameSite: 'lax' });
}

export async function readFlash() {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw));
    if (!data || !data.message) return null;
    if (Date.now() - Number(data.ts || 0) > TTL_MS) return null;
    return { message: String(data.message), kind: data.kind === 'err' ? 'err' : 'ok', ts: Number(data.ts || 0) };
  } catch {
    return null;
  }
}

/** بديل redirect: بياخد نفس الرابط بالـ?ok/?err، بيسجّل الرسالة، وبعدين بيحوّل. */
export async function flashRedirect(url) {
  const target = String(url || '/');
  const [, query = ''] = target.split('?');
  let hasMessage = false;
  if (query) {
    const params = new URLSearchParams(query);
    const ok = params.get('ok');
    const err = params.get('err');
    const message = ok || err || '';
    if (message) {
      await setFlash(message, ok ? 'ok' : 'err');
      hasMessage = true;
    }
  }
  // بارامتر فريد كل مرة عشان الراوتر ما يخدمش نسخة مخزّنة لنفس المسار —
  // بس لما فيه رسالة، التحويلات العادية بتفضل زي ما هي.
  if (!hasMessage) redirect(target);
  const joiner = target.includes('?') ? '&' : '?';
  redirect(`${target}${joiner}_f=${Date.now()}`);
}
