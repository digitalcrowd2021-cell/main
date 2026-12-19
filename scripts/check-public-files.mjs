import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// Static assets are served without staff authentication. Reports belong behind the API.
const root = process.argv[2];
if (!root) throw new Error('Supply a public asset directory');
function inspect(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (item.isSymbolicLink()) throw new Error('Public directory contains a symbolic link');
    if (item.isDirectory()) {
      inspect(join(dir, item.name));
      continue;
    }
    if (/\.(csv|xlsx?|sql|bak|jks|keystore|p12|pem|key)(\.(gz|br|zip))?$/i.test(item.name) ||
        /^\.env($|\.)|firebase-adminsdk.*\.json$/i.test(item.name)) {
      throw new Error('Remove private exports, credentials and backups from public assets before publishing');
    }
  }
}
inspect(root);
console.log('Public file check passed for',root);
