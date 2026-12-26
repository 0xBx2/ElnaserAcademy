import { parseCsv } from './csv';
import { GRADES, STAGES, normalizePhone } from './format';

/**
 * تحويل CSV لصفوف طلاب: بيقبل أسماء أعمدة عربية أو إنجليزي،
 * وبيقول لكل صف لو سليم ولا لأ وليه — قبل أي كتابة في قاعدة البيانات.
 * مفيش عمود بيمسك الدور أو حالة الحساب أو الباسورد: كلهم طلاب دايمًا.
 */

const HEADER_ALIASES = {
  name: ['الاسم', 'اسم', 'name', 'الاسم بالكامل'],
  phone: ['الموبايل', 'رقم الموبايل', 'رقم', 'phone', 'mobile', 'الهاتف'],
  guardian: ['ولي الأمر', 'ولي الامر', 'موبايل ولي الأمر', 'guardian', 'guardianPhone'],
  grade: ['الصف', 'الصف الدراسي', 'grade'],
  stage: ['المرحلة', 'مرحلة', 'نوع التعليم', 'stage'],
  email: ['البريد', 'الايميل', 'الإيميل', 'email'],
};

function matchHeader(cell) {
  const value = String(cell || '').trim().toLowerCase();
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.some((alias) => alias.trim().toLowerCase() === value)) return key;
  }
  return null;
}

function gradeValue(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  const byValue = GRADES.find((grade) => grade.value === value);
  if (byValue) return byValue.value;
  const byLabel = GRADES.find((grade) => grade.label.includes(value) || grade.short.includes(value) || value.includes(grade.short));
  return byLabel ? byLabel.value : 'invalid';
}

/** المرحلة: عام أو أزهر — بنقبل الاسم العربي أو القيمة. */
function stageValue(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  const found = STAGES.find((row) => row.value === value || row.label === value || row.short === value);
  if (found) return found.value;
  if (/أزهر|ازهر|azhar/i.test(value)) return 'azhar';
  if (/عام|general/i.test(value)) return 'general';
  return 'invalid';
}

const PHONE = /^01[0125]\d{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** بيرجّع { rows, error } — كل صف فيه بياناته وحالته. */
export function parseStudentCsv(text) {
  const table = parseCsv(text);
  if (!table.length) return { rows: [], error: 'الملف فاضي' };

  const header = table[0].map(matchHeader);
  if (!header.includes('name') || !header.includes('phone')) {
    return { rows: [], error: 'لازم يكون فيه عمود للاسم وعمود للموبايل (أو name و phone)' };
  }

  const seenPhones = new Map();
  const seenEmails = new Map();

  const rows = table.slice(1).map((cells, index) => {
    const record = { line: index + 2 };
    header.forEach((key, position) => {
      if (key) record[key] = cells[position] || '';
    });

    const name = String(record.name || '').trim();
    const phone = normalizePhone(record.phone);
    const guardian = record.guardian ? normalizePhone(record.guardian) : '';
    const grade = gradeValue(record.grade);
    const stage = stageValue(record.stage);
    const email = record.email ? String(record.email).trim().toLowerCase() : '';

    const problems = [];
    if (name.length < 3) problems.push('الاسم قصير');
    if (!PHONE.test(phone)) problems.push('رقم الموبايل مش صحيح');
    if (guardian && !PHONE.test(guardian)) problems.push('رقم ولي الأمر مش صحيح');
    // المرحلة والصف لازم يكونوا معروفين ومع بعض: طالب من غير مرحلة مابيدخلش أي نطاق
    if (grade === 'invalid') problems.push('الصف مش معروف');
    if (!grade) problems.push('الصف مطلوب');
    if (stage === 'invalid') problems.push('المرحلة مش معروفة (عام أو أزهر)');
    if (!stage) problems.push('المرحلة مطلوبة (عام أو أزهر)');
    if (email && !EMAIL.test(email)) problems.push('البريد مش صحيح');
    if (email && seenEmails.has(email)) problems.push(`البريد مكرر في الملف (سطر ${seenEmails.get(email)})`);
    if (phone && seenPhones.has(phone)) problems.push(`الرقم مكرر في الملف (سطر ${seenPhones.get(phone)})`);

    if (email && !seenEmails.has(email)) seenEmails.set(email, record.line);
    if (phone && !seenPhones.has(phone)) seenPhones.set(phone, record.line);

    return {
      line: record.line,
      name,
      phone,
      guardian: guardian || null,
      grade: grade === 'invalid' ? null : grade,
      stage: stage === 'invalid' ? null : stage,
      email: email || null,
      problems,
      ok: problems.length === 0,
    };
  });

  return { rows, error: null };
}
