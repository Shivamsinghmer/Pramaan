import { randomBytes, createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { desks } from '../server/kanpur.mjs';

const path = '.pramaan-data/staff-keys.txt';
if (existsSync(path) || ['.env', '.env.local'].some(file => existsSync(file) &&
  /^\s*PRAMAAN_STAFF\s*=\s*\S/m.test(readFileSync(file,'utf8')))) {
  throw new Error('Staff credentials already exist. Refusing to overwrite them.');
}
mkdirSync('.pramaan-data', { recursive: true });
const keys = [];
const roster = ['head', ...Object.keys(desks)].map(desk => {
  const key = randomBytes(32).toString('base64url');
  keys.push((desks[desk] || 'District head') + '\t' + key);
  return { id: desk === 'head' ? 'district-head' : desk + '-01', desk,
    hash: createHash('sha256').update(key).digest('hex') };
});
writeFileSync(path, keys.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
appendFileSync('.env.local', "\nPRAMAAN_STAFF='" + JSON.stringify(roster) + "'\n", { mode: 0o600 });
console.log('Local staff keys saved to ' + path + '. Restart the app to load the roster.');
