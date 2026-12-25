import { prisma } from './db';

/**
 * بنك أسئلة الحصة: المدرّس/الأدمن بيدخل الأسئلة والتفسير، والطالب بيتدرب
 * عليها بترتيب مختلف كل مرة، والامتحانات بتتولّد منها.
 * السؤال تابع لحصة، والحصة تابعة لكورس — فبوابة الاشتراك الحالية هي اللي
 * بتحدد مين يقدر يحل.
 */

export const DIFFICULTY = [
  { value: 'easy', label: 'سهل' },
  { value: 'medium', label: 'متوسط' },
  { value: 'hard', label: 'صعب' },
];

function parseOptions(raw) {
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

/** أسئلة حصة معيّنة (للأدمن: كلها، للطالب: النشطة بس). */
export async function listQuestions(lessonId, { includeInactive = false } = {}) {
  const rows = await prisma.bankQuestion.findMany({
    where: { lessonId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: [{ createdAt: 'asc' }],
  });
  return rows.map((row) => ({ ...row, options: parseOptions(row.options) }));
}

export async function countByLesson(lessonIds) {
  const rows = await prisma.bankQuestion.groupBy({
    by: ['lessonId'],
    where: { lessonId: { in: lessonIds }, isActive: true },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.lessonId, row._count._all]));
}

export async function addQuestion({ lessonId, text, options, correctIndex, explanation, difficulty = 'medium', topic = null, createdBy = null }) {
  const clean = (options || []).map((o) => String(o || '').trim()).filter(Boolean);
  if (!String(text || '').trim()) throw new Error('نص السؤال مطلوب');
  if (clean.length < 2) throw new Error('لازم اختيارين على الأقل');
  const idx = Number(correctIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= clean.length) throw new Error('اختار الإجابة الصح');

  return prisma.bankQuestion.create({
    data: {
      lessonId,
      text: String(text).trim(),
      options: JSON.stringify(clean),
      correctIndex: idx,
      explanation: explanation ? String(explanation).trim() : null,
      difficulty,
      topic: topic ? String(topic).trim() : null,
      createdBy,
    },
  });
}

export async function removeQuestion(id) {
  return prisma.bankQuestion.update({ where: { id }, data: { isActive: false } });
}

/**
 * سحب مجموعة للتدريب: عدد محدود، وترتيب عشوائي، ومع استثناء الأسئلة اللي
 * الطالب شافها في المحاولة اللي فاتت (عشان «جرب تاني» يجيب أسئلة مختلفة).
 */
export async function drawSet({ lessonId, count = 5, excludeIds = [] }) {
  const all = await prisma.bankQuestion.findMany({ where: { lessonId, isActive: true } });
  const excluded = new Set(excludeIds);
  const shuffle = (list) => [...list].sort(() => Math.random() - 0.5);
  // الأسئلة اللي الطالب ماشفهاش الأول، وبعدها نكمّل من الباقي لو البنك صغير
  const fresh = shuffle(all.filter((q) => !excluded.has(q.id)));
  const seen = shuffle(all.filter((q) => excluded.has(q.id)));
  const shuffled = [...fresh, ...seen].slice(0, count);
  return shuffled.map((row) => ({
    id: row.id,
    text: row.text,
    options: parseOptions(row.options),
    correctIndex: row.correctIndex,
    explanation: row.explanation,
    points: 1,
  }));
}

/** تصحيح مجموعة: نفس حساب نسبة الامتحان (صح ÷ الإجمالي × ١٠٠). */
export function scoreSet(questions, answers) {
  const results = questions.map((q) => {
    const picked = Number(answers?.[q.id]);
    const correct = Number.isInteger(picked) && picked === q.correctIndex;
    return { id: q.id, picked: Number.isInteger(picked) ? picked : null, correct, correctIndex: q.correctIndex, explanation: q.explanation };
  });
  const total = questions.length || 1;
  const right = results.filter((r) => r.correct).length;
  return { results, right, total: questions.length, percent: Math.round((right / total) * 100) };
}

/** توليد امتحان من أسئلة البنك (بيستخدم نفس جدول Exam/Question بتاع المنصة). */
export async function generateExam({ lessonId, courseId, title, count = 10, durationMinutes = 20 }) {
  const questions = await drawSet({ lessonId, count });
  if (!questions.length) throw new Error('مفيش أسئلة في بنك الحصة دي');

  const exam = await prisma.exam.create({
    data: {
      courseId,
      lessonId,
      title: String(title || 'امتحان من بنك الأسئلة').slice(0, 120),
      durationMinutes: Number(durationMinutes) || 20,
      isPublished: false,
    },
  });
  await prisma.question.createMany({
    data: questions.map((q, i) => ({
      examId: exam.id,
      text: q.text,
      options: JSON.stringify(q.options),
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      points: 1,
      sortOrder: i,
    })),
  });
  return { id: exam.id, count: questions.length };
}
