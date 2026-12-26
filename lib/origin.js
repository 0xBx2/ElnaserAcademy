/**
 * فحص مصدر الطلب لمسارات الـAPI.
 *
 * المتصفحات بتبعت Origin مع أي POST، ولو الطلب جاي من موقع تاني بيبقى مختلف
 * عن هوست الموقع. لو مفيش Origin بنشوف Referer، ولو مفيش الاتنين (طلب من
 * سكربت مش متصفح) بنقبله بس لو معاه كوكي جلسة — والكوكي نفسه SameSite=Lax
 * يعني مش بيتبعت مع طلبات من مواقع تانية.
 */
export function sameOriginOk(request) {
  const host = String(request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!host) return false;

  const matches = (value) => {
    try {
      return new URL(value).host.toLowerCase() === host;
    } catch {
      return false;
    }
  };

  const origin = request.headers.get('origin');
  if (origin) return matches(origin);
  const referer = request.headers.get('referer');
  if (referer) return matches(referer);
  return Boolean(request.headers.get('cookie'));
}

/** رد موحّد للطلبات اللي مصدرها مش الموقع. */
export const crossSite = () => new Response('طلب من مصدر غير معروف', { status: 403 });
