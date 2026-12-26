/**
 * إعدادات SQLite اللي بتفرق في التزامن:
 * - journal_mode=WAL: قرايات ما بتوقفش الكتابة، والعكس.
 * - busy_timeout: الكاتب التاني يستنى بدل ما يرمي «database is locked» فورًا.
 * - foreign_keys=ON: القيود تتحقق فعلًا.
 *
 * بتتنادى مرة واحدة على العميل، وبنتجاهل أي خطأ (قاعدة مش SQLite أو صلاحية).
 */
export async function applySqlitePragmas(client) {
  if (!client || typeof client.$executeRawUnsafe !== 'function') return false;
  try {
    await client.$executeRawUnsafe('PRAGMA journal_mode = WAL');
    await client.$executeRawUnsafe('PRAGMA busy_timeout = 10000');
    await client.$executeRawUnsafe('PRAGMA foreign_keys = ON');
    return true;
  } catch {
    return false;
  }
}
