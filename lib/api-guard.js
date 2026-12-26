/**
 * حراس مسارات الـAPI.
 * بيرجّعوا { user, scope } أو { response } — والمستدعي بيرجّع الـresponse لو موجود.
 * مفيش فشل مفتوح: أي حالة مش متأكدين منها بترجّع 403.
 */

import { getCurrentUser } from './auth';
import { adminScope, canManageCourse } from './access';

export const forbidden = (message = 'غير مسموح') => new Response(message, { status: 403 });
export const badRequest = (message = 'طلب غير صالح') => new Response(message, { status: 400 });

/** أدمن معروف النطاق. */
export async function adminApi() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return { response: forbidden() };
  if (user.mustChangePassword) return { response: forbidden('لازم تغيّر الباسورد الأول') };
  const scope = adminScope(user);
  if (!scope) return { response: forbidden('حسابك الإداري مالوش نطاق محدد') };
  return { user, scope };
}

/** الأدمن الكامل بس (المال والتقارير العامة). */
export async function superAdminApi() {
  const guard = await adminApi();
  if (guard.response) return guard;
  if (guard.scope.level !== 'super') return { response: forbidden('العملية دي للأدمن الكامل بس') };
  return guard;
}

/** أدمن الكورس ده. */
export async function courseApi(courseId) {
  const guard = await adminApi();
  if (guard.response) return guard;
  if (guard.scope.level === 'super') return guard;
  if (!courseId || !(await canManageCourse(guard.user, courseId))) {
    return { response: forbidden('الكورس ده مش ضمن نطاقك') };
  }
  return guard;
}

/** فلتر مادة أدمن المادة: بيرجّع شرط Prisma أو null للأدمن الكامل. */
export function subjectFilter(scope) {
  return scope && scope.level === 'subject' ? scope.subjectId : null;
}
