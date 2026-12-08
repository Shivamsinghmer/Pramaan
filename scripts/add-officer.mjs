import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { desks } from '../server/kanpur.mjs';

const [desk,id]=process.argv.slice(2);
if (!Object.hasOwn(desks,desk) || !/^[a-z][a-z0-9-]{2,47}$/.test(id || ''))
  throw new Error('Use node scripts/add-officer.mjs <desk> <unique-officer-id>. Desks: '+Object.keys(desks).join(', '));
const env=readFileSync('.env.local','utf8');
const line=/^PRAMAAN_STAFF='(.+)'\r?$/m;
const match=env.match(line);
if (!match) throw new Error('Run scripts/setup-staff.mjs to initialize the local roster.');
const roster=JSON.parse(match[1]);
if (roster.some(o=>o.id===id)) throw new Error('Choose a unique officer ID.');
const key=randomBytes(32).toString('base64url');
roster.push({desk,id,hash:createHash('sha256').update(key).digest('hex')});
appendFileSync('.pramaan-data/staff-keys.txt',desks[desk]+' ('+id+')\t'+key+'\n',{mode:0o600});
writeFileSync('.env.local',env.replace(line,()=> "PRAMAAN_STAFF='"+JSON.stringify(roster)+"'"));
console.log('Added '+id+' to '+desks[desk]+'. Restart the local server.');
