'use strict';

/**
 * تجهيز متغيّرات التخزين قبل أي حاجة بتقراها (start.js و prisma/seed.js).
 *
 * المشكلة اللي الملف ده بيحلها: لو .env فيه مسار نسبي زي
 * DATABASE_URL="file:../elnaser-data/elnaser.db" (زي .env.example)، العملية
 * اللي بتشتغل من /home/container بتفكّه لبره الكونتينر (/home/elnaser-data)
 * وتموت بـ ENOENT. هنا بنقرا .env، وبنحوّل أي مسار نسبي لمطلق **جوه** مجلد
 * التشغيل، وأي مسار بيحاول يخرج بره بيترد لجوه.
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DB = 'elnaser-data/elnaser.db';
const DEFAULT_UPLOADS = 'elnaser-data/uploads';

function loadEnvFile(root) {
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    // البيئة بتغلب الملف (البانل بيبعت المتغيّرات في البيئة)
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

function insideRoot(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * مسار نسبي → مطلق جوه مجلد التشغيل، وأي مسار نسبي بيحاول يخرج بره بيترد لجوه.
 * المسار المطلق بيتحترم زي ما هو (البانل ممكن يحطّ البيانات في مكان تاني).
 */
function resolveInside(root, value, fallbackName) {
  const raw = String(value || '').trim();
  const base = raw || fallbackName;
  if (path.isAbsolute(base)) return path.normalize(base);
  const abs = path.resolve(root, base);
  if (insideRoot(root, abs)) return abs;
  const clamped = path.join(root, 'elnaser-data', path.basename(abs));
  console.error(`[WARN] relative path "${raw}" points outside the container - using ${clamped}`);
  return clamped;
}

function resolveDatabaseUrl(root, url) {
  const value = String(url || '').trim();
  if (!value) return `file:${path.join(root, DEFAULT_DB)}`;
  const match = /^file:(.*)$/.exec(value);
  if (!match) return value; // مش SQLite — بنسيبه زي ما هو
  return `file:${resolveInside(root, match[1], DEFAULT_DB)}`;
}

function prepareStorage(root) {
  loadEnvFile(root);

  const databaseUrl = resolveDatabaseUrl(root, process.env.DATABASE_URL);
  const uploadDir = resolveInside(root, process.env.UPLOAD_DIR, DEFAULT_UPLOADS);

  process.env.DATABASE_URL = databaseUrl;
  process.env.UPLOAD_DIR = uploadDir;

  const dbFile = databaseUrl.replace(/^file:/, '');
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });

  return { databaseUrl, dbFile, uploadDir };
}

module.exports = { prepareStorage, resolveInside, resolveDatabaseUrl, loadEnvFile };
