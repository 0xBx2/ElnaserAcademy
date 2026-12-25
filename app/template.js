import { headers } from 'next/headers';
import { readFlash } from '@/lib/flash';
import FlashClear from '@/components/FlashClear';

/**
 * الرسالة بتترندر هنا لكل الصفحات بره /admin، واللوحة عندها template بتاعها
 * (app/admin/template.js) عشان ما تتكررش مرتين.
 */
export default async function RootTemplate({ children }) {
  const pathname = (await headers()).get('x-pathname') || '';
  if (pathname.startsWith('/admin')) return children;

  const flash = await readFlash();
  return (
    <>
      {flash ? (
        <div className="wrap" style={{ paddingTop: 14 }}>
          <p className={flash.kind === 'err' ? 'form-err' : 'form-ok'}>{flash.message}</p>
        </div>
      ) : null}
      {flash ? <FlashClear ts={flash.ts} /> : null}
      {children}
    </>
  );
}
