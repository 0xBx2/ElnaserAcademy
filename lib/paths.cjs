'use strict';

/**
 * مسارات البيانات (الرفع + السجلات).
 *
 * الاسم الجديد naser-data، والاسم القديم elshehab-data بيتقري لو موجود
 * عشان البيانات على السيرفر ما تتوهش قبل ما تتنقل بالاسم الجديد.
 * لو الاتنين مش موجودين، بنعمل الجديد في نفس المكان اللي القديم كان بيتعمل فيه.
 */

const fs = require('node:fs');
const path = require('node:path');

const NEW = 'naser-data';
// أسماء كانت مستخدمة قبل كده: elnaser-data في DEPLOY.md و.env.example،
// وelshehab-data في النسخة القديمة. الاتنين بيتقروا لو موجودين.
const LEGACY = ['elnaser-data', 'elshehab-data'];

function exists(target) {
  try {
    return fs.existsSync(target);
  } catch {
    return false;
  }
}

function firstExisting(candidates, fallback) {
  for (const candidate of candidates) {
    if (exists(candidate)) return candidate;
  }
  return fallback;
}

/** مجلد الرفع: فيديوهات و PDF. */
function uploadsDir() {
  const env = String(process.env.UPLOAD_DIR || '').trim();
  if (env) return path.resolve(env);
  const root = process.cwd();
  const candidates = [path.join(root, NEW, 'uploads'), path.join(root, '..', NEW, 'uploads')];
  for (const name of LEGACY) {
    candidates.push(path.join(root, name, 'uploads'), path.join(root, '..', name, 'uploads'));
  }
  return firstExisting(candidates, path.join(root, '..', NEW, 'uploads'));
}

/** مجلد السجلات. */
function logsDir() {
  const env = String(process.env.LOG_DIR || '').trim();
  if (env) return path.resolve(env);
  const root = process.cwd();
  const candidates = [path.join(root, NEW, 'logs'), path.join(root, '..', NEW, 'logs')];
  for (const name of LEGACY) {
    candidates.push(path.join(root, name, 'logs'), path.join(root, '..', name, 'logs'));
  }
  return firstExisting(candidates, path.join(root, NEW, 'logs'));
}

/** مجلد البيانات ككل (اللي فيه uploads و logs). */
function dataDir() {
  const env = String(process.env.DATA_DIR || '').trim();
  if (env) return path.resolve(env);
  return path.dirname(uploadsDir());
}

module.exports = { uploadsDir, logsDir, dataDir, NEW, LEGACY };
