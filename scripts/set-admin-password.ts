import bcrypt from 'bcryptjs';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Usage:
 *   npx tsx scripts/set-admin-password.ts <email> <password> [--remote | --local]
 */
const [, , emailArg, passwordArg, ...rest] = process.argv;
if (!emailArg || !passwordArg) {
  console.error(
    'Usage: npx tsx scripts/set-admin-password.ts <email> <password> [--remote|--local]'
  );
  process.exit(1);
}

const email = emailArg.trim().toLowerCase();
const isRemote = rest.includes('--remote');
const targetFlag = isRemote ? '--remote' : '--local';

async function main() {
  const hash = await bcrypt.hash(passwordArg, 10);
  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const accountId = crypto.randomUUID();

  const esc = (s: string) => s.replace(/'/g, "''");

  // Upsert user (keeping existing user id if email already exists) and upsert credential account
  const sql = `
INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
VALUES ('${userId}', '${esc(email.split('@')[0] || 'Admin')}', '${esc(email)}', 1, NULL, '${now}', '${now}')
ON CONFLICT("email") DO UPDATE SET "emailVerified" = 1, "updatedAt" = '${now}';

INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
SELECT '${accountId}', u."id", 'credential', u."id", '${esc(hash)}', '${now}', '${now}'
FROM "user" u WHERE u."email" = '${esc(email)}'
ON CONFLICT("providerId", "accountId") DO UPDATE SET "password" = excluded."password", "updatedAt" = '${now}';
`;

  const tmpFile = path.join('/tmp', `letdown-set-pw-${Date.now()}.sql`);
  fs.writeFileSync(tmpFile, sql);
  try {
    execFileSync(
      'wrangler',
      ['d1', 'execute', 'letdown', `--file=${tmpFile}`, targetFlag],
      { stdio: 'inherit', env: { ...process.env, CI: 'true' } }
    );
    console.log(`Password updated for ${email} (${targetFlag})`);
  } finally {
    fs.unlinkSync(tmpFile);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
