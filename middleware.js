import { NextResponse } from 'next/server';

/**
 * بيحطّ مسار الطلب في هيدر، عشان app/template.js يعرف إذا كان جوه /admin
 * ولا لأ من غير ما يقرأ مسار مش متاح ليه.
 */
export function middleware(request) {
  const headers = new Headers(request.headers);
  headers.set('x-pathname', request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons|fonts|img|pdf.worker.min.mjs).*)'],
};
