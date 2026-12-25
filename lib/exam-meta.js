/**
 * بيانات مشتركة لأسئلة الامتحانات — مش خاصة بمادة معينة.
 * المواضيع بقت نص حر بيتكتب مع السؤال، مش قايمة ثابتة لمادة واحدة.
 */

export const DIFFICULTIES = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
};

export const DIFFICULTY_KEYS = Object.keys(DIFFICULTIES);

/** اسم الموضوع للعرض: النص زي ما الأستاذ كتبه. */
export function topicLabel(topic) {
  const raw = String(topic || '').trim();
  return raw || 'من غير موضوع';
}
