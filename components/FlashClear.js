'use client';

import { useEffect } from 'react';

/** بينضّف رسالة الفلاش من الكوكي بعد ما الصفحة عرضتها. */
export default function FlashClear() {
  useEffect(() => {
    fetch('/api/flash/clear', { method: 'POST' }).catch(() => {});
  }, []);
  return null;
}
