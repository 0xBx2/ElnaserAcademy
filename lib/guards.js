/**
 * حراس الـServer Actions.
 *
 * كل أكشن إداري بيبدأ من هنا بدل ما يكتب الفحص بنفسه: الدور، المستوى،
 * والنطاق (مادة/كورس/طالب). الفشل بيرجّع المستخدم لصفحة بدل ما يرمي خطأ خام.
 */

import { getCurrentUser } from './auth';
import { flashRedirect as redirect } from './flash';
import { adminScope, canManageCourse, canManageStudent, canManageSubject } from './access';
import { prisma } from './db';

const deny = (message, back = '/admin') => redirect(`${back}?err=${encodeURIComponent(message)}`);

/** أدمن معروف النطاق (كامل أو مادة). */
export async function requireAdminAction(back = '/admin') {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') await redirect(`/login?next=${encodeURIComponent(back)}`);
  if (user.mustChangePassword) await redirect('/account/change-password?first=1');
  if (!adminScope(user)) await deny('حسابك الإداري مالوش نطاق محدد — كلّم الأدمن الكامل', back);
  return user;
}

/** الأدمن الكامل بس: المال، الإعدادات، الإداريين، البوتات، البث، الاستيراد. */
export async function requireSuperAdminAction(back = '/admin') {
  const user = await requireAdminAction(back);
  if (adminScope(user).level !== 'super') await deny('العملية دي للأدمن الكامل بس', back);
  return user;
}

/** أدمن المادة دي (أو الأدمن الكامل). */
export async function requireSubjectAdminAction(subjectId, back = '/admin') {
  const user = await requireAdminAction(back);
  const scope = adminScope(user);
  if (scope.level === 'super') return user;
  if (!subjectId || !canManageSubject(user, subjectId)) await deny('المادة دي مش ضمن نطاقك', back);
  return user;
}

/** أدمن الكورس ده (أو الأدمن الكامل). */
export async function requireCourseAdminAction(courseId, back = '/admin') {
  const user = await requireAdminAction(back);
  const scope = adminScope(user);
  if (scope.level === 'super') return user;
  if (!courseId || !(await canManageCourse(user, courseId))) await deny('الكورس ده مش ضمن نطاقك', back);
  return user;
}

/** أدمن الطالب ده (أو الأدمن الكامل). */
export async function requireStudentAdminAction(studentId, back = '/admin') {
  const user = await requireAdminAction(back);
  const scope = adminScope(user);
  if (scope.level === 'super') return user;
  if (!studentId || !(await canManageStudent(user, studentId))) await deny('الطالب ده مش ضمن نطاقك', back);
  return user;
}

/** أدمن الامتحان ده — بنقرا كورس الامتحان من القاعدة مش من الفورم. */
export async function requireExamAdminAction(examId, back = '/admin') {
  const user = await requireAdminAction(back);
  if (adminScope(user).level === 'super') return user;
  const exam = await prisma.exam.findUnique({ where: { id: String(examId || '') }, select: { courseId: true } });
  if (!exam) await deny('الامتحان مش موجود', back);
  return requireCourseAdminAction(exam.courseId, back);
}

/** أدمن الدرس ده — كورس الدرس من القاعدة. */
export async function requireLessonAdminAction(lessonId, back = '/admin') {
  const user = await requireAdminAction(back);
  if (adminScope(user).level === 'super') return user;
  const lesson = await prisma.lesson.findUnique({ where: { id: String(lessonId || '') }, select: { courseId: true } });
  if (!lesson) await deny('الحصة مش موجودة', back);
  return requireCourseAdminAction(lesson.courseId, back);
}

/** أدمن المادة بتاعة الملف ده — المادة من القاعدة. */
export async function requireMaterialAdminAction(materialId, back = '/admin') {
  const user = await requireAdminAction(back);
  if (adminScope(user).level === 'super') return user;
  const material = await prisma.material.findUnique({ where: { id: String(materialId || '') }, select: { courseId: true } });
  if (!material) await deny('الملف مش موجود', back);
  return requireCourseAdminAction(material.courseId, back);
}
