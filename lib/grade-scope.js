import { GRADES, STAGES } from './format.js';

/**
 * نطاق المرحلة والصف: الطالب بيشوف محتوى مرحلته وصفه بس.
 * الأدمن (والأستاذ) بيشوف كل حاجة، وولي الأمر بيشوف حساب ابنه زي ما هو.
 */
export function scopeTrack(user) {
  if (!user || user.role !== 'student') return null;
  const stage = STAGES.some((row) => row.value === user.stage) ? user.stage : null;
  const grade = GRADES.some((row) => row.value === user.grade) ? user.grade : null;
  if (!stage && !grade) return null;
  return { stage, grade };
}

export function scopeGrade(user) {
  const track = scopeTrack(user);
  return track ? track.grade : null;
}

export function scopeStage(user) {
  const track = scopeTrack(user);
  return track ? track.stage : null;
}

/**
 * هل الكورس متاح لنطاق الطالب؟
 * الكورس اللي مرحلته أو صفه فاضي بيظهر للكل — ده محتوى مش مخصص.
 */
export function courseInTrack(course, track) {
  if (!track) return true;
  if (!course) return false;
  if (track.stage && course.stage && course.stage !== track.stage) return false;
  if (track.grade && course.grade && course.grade !== track.grade) return false;
  return true;
}
