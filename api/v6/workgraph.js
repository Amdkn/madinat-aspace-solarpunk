import { readV6Projection } from '../../gateway/v6Workgraph.mjs';

// Production is deliberately closed. The dedicated preview URL must also be
// protected by Vercel Authentication for the owning team (no custom-domain bypass).
export default async function workgraph(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const deployment = process.env.VERCEL_URL;
  if (process.env.VERCEL_ENV !== 'preview' || !deployment ||
      typeof req.headers.host !== 'string' || req.headers.host !== deployment ||
      !/-amd-lab\.vercel\.app$/.test(deployment)) {
    return res.status(404).json({ error: 'not_found' });
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'read_only' });
  }
  const { V6_WORKGRAPH_URL, V6_WORKGRAPH_TOKEN } = process.env;
  if (!V6_WORKGRAPH_URL || !V6_WORKGRAPH_TOKEN) return res.status(503).json({ error: 'source_unavailable' });
  try { return res.status(200).json(await readV6Projection(V6_WORKGRAPH_URL, V6_WORKGRAPH_TOKEN)); }
  catch { return res.status(502).json({ error: 'source_unavailable' }); }
}
