/** رموز الناصر — SVG بخط واحد، بتاخد لونها من currentColor. */

const markProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

/** علامة الصف — كأس مدرّج بمستوى مختلف لكل صف */
export function GradeMark({ grade = '1', className = 'mark', ...rest }) {
  const level = grade === '3' ? 10.4 : grade === '2' ? 12.4 : 14.2;
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M9.5 3h5M10.5 3v5.4L5.8 17a2.6 2.6 0 0 0 2.3 4h7.8a2.6 2.6 0 0 0 2.3-4l-4.7-8.6V3" />
      <path d={`M7.1 ${level + 2.6}c1.6-1.4 3.2 1.2 4.9 0s3.2 1.2 4.9 0`} />
      <path d={`M7.6 ${level}h8.8`} />
    </svg>
  );
}
