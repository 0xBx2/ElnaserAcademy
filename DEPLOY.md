# النشر على Pterodactyl

المنصة Node.js جوه سيرفر في البانل. البورت بيجي من البانل، والدومين بيتمدّم من الهوست
على البورت ده بـ nginx + Let's Encrypt.

## 1) إعدادات الـ egg

| الحقل | القيمة |
|---|---|
| Startup Command | `bash -lc 'cd /home/container && git init -q && git remote add origin https://github.com/0xBx2/ElnaserAcademy.git 2>/dev/null; git fetch --depth=1 origin main && git reset --hard origin/main && npm install --omit=dev && node start.js'` |
| `MAIN_FILE` | `start.js` |
| `NODE_ARGS` | (فاضي) |
| `NODE_PACKAGES` | (فاضي) |
| `PORT` | البورت اللي البانل بيديه (25569 للسيرفر الجديد) |

**ليه `git init` + `git remote add`؟** السيرفر الجديد بيبدأ بكونتينر فاضي: مفيش `.git` خالص،
فأول أمر `git fetch` بيفشل بـ `fatal: not a git repository` و exit 128. السطر الأول بيعمل
ريبو فاضي وبيوصّل الـ remote، وبعد كده الـ fetch بيشتغل. الـ `2>/dev/null;` مقصودة: من تاني
restart الـ remote موجود بالفعل، والخطأ بيتغطى والتنفيذ بيكمّل.

كل restart بيعمل fetch + reset على origin/main، وبعدها `start.js` بيتولى:
`prisma migrate deploy` → `seed` (لو ADMIN_PHONE متظبط) → `next build` (لو المصدر اتغيّر) → `next start`.

## 2) متغيّرات البيئة

```
DATABASE_URL=file:/home/container/naser-data/elnaser.db
UPLOAD_DIR=/home/container/naser-data/uploads
BASE_URL=https://<اسم-الدومين>.duckdns.org
MAX_UPLOAD_MB=512
TRUST_PROXY=1
ADMIN_NAME=أكاديمية الناصر التعليمية
ADMIN_PHONE=01xxxxxxxxx
ADMIN_PASSWORD=<كلمة سر قوية>
```

`DATABASE_URL` و`UPLOAD_DIR` برة مجلد الكود. `PORT` البانل بيضيفه، متكتبهوش.

`start.js` و`prisma/seed.js` بيقروا `.env` بنفسهم قبل أي خطوة، وبيحوّلوا أي مسار
نسبي لمطلق جوه مجلد التشغيل (`/home/container`). يعني `./naser-data/...` في `.env`
بيكفي، وأي مسار نسبي بيحاول يطلع بره الكونتينر بيترد لجوه — الـ seed مابيموتش بـ ENOENT
على `/home/naser-data` تاني. لو مكتبت الحقلين خالص، الافتراضي `./naser-data` جوه المجلد.
ممنوع أي سر في الريبو.

## 3) أول تشغيل

1. البانل بيعمل `npm install` و`node start.js` لوحده.
2. `start.js` بيعمل migrate + seed (بي-create أول **super admin** من `ADMIN_PHONE` و`ADMIN_PASSWORD`).
3. محتوى تجريبي (اختياري): `node prisma/seed.js --demo` من كونسول السيرفر.
4. باقي المدرّسين والمواد والصور من `/admin`.

## 4) برة التطبيق

- DuckDNS: اسم جديد يشاور على IP السيرفر.
- nginx: نفس بلوك الموقع التاني، مع `proxy_pass http://127.0.0.1:<PORT>;` و`X-Forwarded-For`.
- الشهادة: `certbot --nginx -d <الدومين>`.
- Security group: 80 و443 للعالم، والبورت الداخلي مش محتاج يفتح لو nginx على نفس الجهاز.

## 5) بعد أول تشغيل

- `/` بيفتح والفوتر فيه «Dev By Haydra».
- `/login` بيدخل بـ ADMIN_PHONE.
- `/admin/subjects` فيه 4 مواد، و`/admin/teachers` فيها 5 مدرّسين.
- `/courses` بتعرض كورسات المنشورة، و`/teachers` صور المدرّسين.
- اللوج مكتوب فيه `prisma migrate deploy` ثم `next build` ثم `next start` من غير أخطاء.

## ملاحظات SQLite في الإنتاج

- التطبيق بيشغّل `PRAGMA journal_mode = WAL` و`busy_timeout = 10000` و`foreign_keys = ON`
  مرة واحدة على عميل Prisma (`lib/db-pragmas.js`). من غيرهم أي كتابة متزامنة بترمي
  «database is locked» على طول.
- WAL بيعمل ملفين جانب قاعدة البيانات: `-wal` و`-shm`. النسخ الاحتياطي بياخدهم في
  الاعتبار (بيستخدم VACUUM INTO اللي بيقرا الحالة المتفق عليها)، فمتنسخش الملف لوحده.
- SQLite بتقفل الكتابة لمعاملة واحدة في المرة. أي مسار جديد بيكتب بالتوازي محتاج
  إعادة محاولة عند القفل — شوف `redeemLessonWithRetry` في `lib/codes-redeem.js`.
