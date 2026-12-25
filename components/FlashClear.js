'use client';

import { useEffect } from 'react';

/** بينضّف رسالة الفلاش اللي اتعرضت بس (بالوقت بتاعها). */
export default function FlashClear({ ts = 0 }) {
  useEffect(() => {
    fetch('/api/flash/clear', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ts }),
    }).catch(() => {});
  }, [ts]);
  return null;
}
