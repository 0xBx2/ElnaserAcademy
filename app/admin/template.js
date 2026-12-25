import { readFlash } from '@/lib/flash';
import FlashClear from '@/components/FlashClear';

/**
 * template بيرندر من جديد مع كل تنقّل جوه اللوحة (مش زي layout اللي بيتحفظ)،
 * فالرسالة اللي جاية من إجراء بتظهر على الصفحة اللي بعد التحويل مهما كانت.
 */
export default async function AdminTemplate({ children }) {
  const flash = await readFlash();
  return (
    <>
      {flash ? (
        <p className={flash.kind === 'err' ? 'form-err' : 'form-ok'} style={{ marginBottom: 14 }}>
          {flash.message}
        </p>
      ) : null}
      {flash ? <FlashClear ts={flash.ts} /> : null}
      {children}
    </>
  );
}
