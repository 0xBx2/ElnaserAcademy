'use strict';

/**
 * اختبار تجهيز مسارات التخزين (scripts/env-paths.js):
 * المسارات النسبية لازم تتحوّل لمطلقة جوه مجلد التشغيل، وأي محاولة خروج
 * من المجلد لازم تترد لجوه — ده اللي كان بيقتل seed على السيرفر بـ ENOENT.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareStorage } = require('./env-paths.js');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

function freshRoot(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `envpaths-${name}-`));
  return root;
}

function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) { saved[key] = process.env[key]; }
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  try { return fn(); } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

const inside = (root, target) => {
  const rel = path.relative(root, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

// 1) من غير أي متغيّرات: الافتراضي جوه مجلد التشغيل
const rootA = freshRoot('defaults');
const a = withEnv({ DATABASE_URL: undefined, UPLOAD_DIR: undefined }, () => prepareStorage(rootA));
check('الافتراضي بيحطّ قاعدة البيانات جوه المجلد', inside(rootA, a.dbFile), a.dbFile);
check('الافتراضي بيحطّ الرفع جوه المجلد', inside(rootA, a.uploadDir), a.uploadDir);
check('مجلد قاعدة البيانات اتعمل', fs.existsSync(path.dirname(a.dbFile)));

// 2) مسار نسبي بيحاول يخرج بره: بيترد لجوه
const rootB = freshRoot('escape');
const b = withEnv({ DATABASE_URL: 'file:../elnaser-data/elnaser.db', UPLOAD_DIR: '../elnaser-data/uploads' },
  () => prepareStorage(rootB));
check('مسار نسبي طالع بره اترد لجوه (قاعدة البيانات)', inside(rootB, b.dbFile), b.dbFile);
check('مسار نسبي طالع بره اترد لجوه (الرفع)', inside(rootB, b.uploadDir), b.uploadDir);
check('مجلد قاعدة البيانات اتعمل جوه المجلد', fs.existsSync(path.dirname(b.dbFile)));

// 3) مسار مطلق سليم بيفضل زي ما هو
const rootC = freshRoot('absolute');
const abs = path.join(rootC, 'data', 'custom.db');
const c = withEnv({ DATABASE_URL: `file:${abs}`, UPLOAD_DIR: path.join(rootC, 'up') },
  () => prepareStorage(rootC));
check('المسار المطلق بيفضل زي ما هو', c.dbFile === abs, c.dbFile);

for (const root of [rootA, rootB, rootC]) {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log(`\n${pass} نجح · ${fail} فشل`);
process.exit(fail ? 1 : 0);
