import { desks } from './kanpur.mjs';
import { fixtures, populateDemo } from './demo.mjs';
import { store } from './store.mjs';
import { disputeRevision } from './dispute-revision.mjs';

// Fixed, fictional identities. The allocator needs unique identifiers for each
// account, but none of these are live authentication digests.
export const judgeRoster = ['head', ...Object.keys(desks), 'city-water'].map((desk,index) => {
  const number = String(index+1).padStart(2,'0');
  const prefix = desks[desk] || 'District head';
  return {
    id:'sample-'+number, desk, hash:'sample-'+number, key:'DEMO-'+number,
    label:desk==='city-water' ? prefix+(index===2?' · 1':' · 2') : prefix,
  };
});

// The ordinary staff workflow runs against temporary tables only. A session
// survives signing out to switch desks, including on a different Vercel worker.
// Neither the live schema nor the staff practice schema is in the search path.
export async function withJudgeSession(session, action, run) {
  if (action==='approval-alerts') {
    const {rows:[snapshot]}=await store.query(`SELECT
      ARRAY(SELECT r.id FROM jsonb_to_recordset(s.snapshot->'requests') AS r(id text,kind text,state text)
        WHERE r.state='pending' AND r.kind IN ('funding','transfer','task')) AS ids,
      (SELECT jsonb_agg(jsonb_build_object('id',c.id,'alert',c.data->>'alert','feedback',c.data->>'feedback','feedbackAt',c.data->>'feedbackAt'))
        FROM jsonb_to_recordset(s.snapshot->'rows') AS c(id text,data jsonb)
        WHERE c.data->>'status'='Disputed') AS disputes
      FROM public.pramaan_judge_sessions s WHERE s.session_id=$1 AND s.expires>now()`,[session]);
    return {ids:snapshot?.ids ?? [],disputeRevision:disputeRevision(snapshot?.disputes ?? [])};
  }
  return store.transaction(async tx => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['judge:'+session]);
    await tx.query('DELETE FROM public.pramaan_judge_sessions WHERE expires <= now()');
    const {rows:[saved]} = await tx.query(
      'SELECT snapshot FROM public.pramaan_judge_sessions WHERE session_id=$1',[session]);
    await tx.query('SET LOCAL search_path TO pg_temp');
    await tx.query('CREATE TEMP TABLE pramaan_complaints (id text PRIMARY KEY, data jsonb NOT NULL) ON COMMIT DROP');
    await tx.query(`CREATE TEMP TABLE pramaan_assignments (
      complaint text PRIMARY KEY, officer text NOT NULL, assigned timestamptz DEFAULT now()
    ) ON COMMIT DROP`);
    await tx.query(`CREATE TEMP TABLE pramaan_requests (
      id uuid PRIMARY KEY, complaint text NOT NULL, kind text NOT NULL, source text NOT NULL,
      author text NOT NULL, reason text NOT NULL, destination text, amount integer, proposed text,
      created timestamptz DEFAULT now(), state text DEFAULT 'pending', reviewer text,
      decision text, decided timestamptz
    ) ON COMMIT DROP`);
    await tx.query('CREATE TEMP TABLE pramaan_evidence (request_id uuid PRIMARY KEY, photo bytea NOT NULL) ON COMMIT DROP');
    const {rows,requests,photos=[]} = saved?.snapshot ?? fixtures(judgeRoster);
    const placeholder = await populateDemo(tx,rows,requests);
    if (photos.length) {
      await tx.query(`INSERT INTO pramaan_evidence
        SELECT id,decode(photo,'base64') FROM jsonb_to_recordset($1::jsonb) AS p(id uuid,photo text)
        ON CONFLICT (request_id) DO UPDATE SET photo=excluded.photo`,[JSON.stringify(photos)]);
    }
    const result = await run(tx);
    if (saved && ['load','evidence'].includes(action)) return result;
    await tx.query(`INSERT INTO public.pramaan_judge_sessions(session_id,snapshot,expires)
      SELECT $1,jsonb_build_object(
        'rows',(SELECT jsonb_agg(r) FROM (SELECT c.id,c.data,a.officer FROM pramaan_complaints c
          JOIN pramaan_assignments a ON a.complaint=c.id) r),
        'requests',(SELECT jsonb_agg(r) FROM pramaan_requests r),
        'photos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',request_id,'photo',encode(photo,'base64')))
          FROM pramaan_evidence WHERE photo<>$2::bytea),'[]'::jsonb)
      ), now()+interval '24 hours'
      ON CONFLICT (session_id) DO UPDATE SET snapshot=excluded.snapshot`,[session,placeholder]);
    return result;
  });
}
