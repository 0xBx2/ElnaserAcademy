import { cache } from 'react';
import { prisma } from './db';

/**
 * محتوى الموقع اللي الأستاذ بيعدّله من لوحة التحكم.
 * القيم اللي تحت هي البداية بس — أي قيمة محفوظة في قاعدة البيانات بتغلبها.
 */
export const DEFAULT_SETTINGS = {
  siteName: 'أكاديمية الناصر التعليمية',
  teacherName: 'أكاديمية الناصر التعليمية',
  teacherTitle: 'عربي · رياضيات · إنجليزي',
  tagline: 'دروس العربية والرياضيات والإنجليزية لطلاب الأزهر والمرحلة الثانوية والعامة.',
  logoMark: 'monogram',
  logoShowName: '1',
  announcement: '',
  // نصوص مؤقتة (placeholder) لحد ما الأستاذ يبعت النصوص النهائية
  heroTitle: 'ثلاث مواد، مدرّس لكل مادة.',
  heroLead:
    'عربي ورياضيات وإنجليزي في مكان واحد: شرح حصة ورا حصة، مذكرات PDF، وامتحانات بتصحح نفسها — لطلاب الأزهر والمرحلة الثانوية والعامة.',
  aboutText:
    'أكاديمية الناصر التعليمية — دروس العربية والرياضيات والإنجليزية والمواد الشرعية لطلاب الأزهر والمرحلة الثانوية والعامة.',
  quote: 'التعليم اللي بيبني الفهم، مش الحفظ.',
  phone: '',
  whatsapp: '',
  vodafoneCash: '',
  instapay: '',
  facebook: '',
  youtube: '',
  telegram: '',
  teacherPhoto: '',
  studentsCount: '',
  requireEmailVerification: '1',
};

/** كل الإعدادات مدمجة مع القيم الافتراضية. */
export const getSettings = cache(async () => {
  let rows = [];
  try {
    rows = await prisma.setting.findMany();
  } catch {
    // قاعدة البيانات لسه ما اتعملتش (أول تشغيل): نرجع الافتراضي
    return { ...DEFAULT_SETTINGS };
  }
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return { ...DEFAULT_SETTINGS, ...stored };
});

export async function saveSettings(values) {
  const entries = Object.entries(values).filter(([key]) => key in DEFAULT_SETTINGS);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        update: { value: String(value ?? '') },
        create: { key, value: String(value ?? '') },
      })
    )
  );
}

/** أرقام التواصل جاهزة للاستخدام في اللينكات. */
export function contactLinks(settings) {
  const wa = String(settings.whatsapp || settings.phone || '').replace(/\D/g, '');
  return {
    whatsapp: wa ? `https://wa.me/${wa.startsWith('20') ? wa : `20${wa.replace(/^0/, '')}`}` : '',
    phone: String(settings.phone || ''),
  };
}
