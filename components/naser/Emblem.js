import { MARK_VIEWBOX, MARK_MAIN, MARK_ACCENT } from './mark-paths';

/**
 * علامة أكاديمية الناصر — الطاقية والكتاب، نفس رسمة المالك بعد تحويلها لفيكتور.
 * اللونين من متغيّرات الهوية، فبتتقلب مع الثيم من غير ملف تاني.
 */
export function EmblemMark({ className = 'en-mark', ...rest }) {
  return (
    <svg className={className} viewBox={MARK_VIEWBOX} fill="none" aria-hidden="true" focusable="false" {...rest}>
      <path fill="var(--en-logo-accent, #6A45D8)" fillRule="evenodd" d={MARK_ACCENT} />
      <path fill="var(--en-logo-main, #9B7CFF)" fillRule="evenodd" d={MARK_MAIN} />
    </svg>
  );
}
