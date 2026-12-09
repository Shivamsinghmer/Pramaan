import { createHash } from 'node:crypto';

// Compare both versions of a dispute even if its two replies share a timestamp.
// Only the fingerprint leaves the server on an unchanged dashboard poll.
export function disputeRevision(rows) {
  const disputes=rows.map(({id,alert,feedback,feedbackAt})=>[id,alert ?? null,feedback ?? null,feedbackAt ?? null]);
  disputes.sort(([a],[b])=>a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify(disputes)).digest('hex');
}
