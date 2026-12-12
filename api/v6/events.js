// Preview-only bridge. Vercel Authentication protects the direct team URL.
export default async function events(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const hostname=process.env.VERCEL_URL;
  if (process.env.VERCEL_ENV !== 'preview' || !hostname ||
      req.headers.host !== hostname || !/-amd-lab\.vercel\.app$/.test(hostname)) {
    return res.status(404).json({error:'not_found'});
  }
  if (req.method !== 'GET') return res.status(405).json({error:'read_only'});
  const raw=process.env.V6_WORKGRAPH_URL;
  const token=process.env.V6_WORKGRAPH_TOKEN;
  if (!raw || !token) return res.status(503).json({error:'source_unavailable'});
  const controller=new AbortController();
  const stop=()=>controller.abort();
  res.on('close',stop);
  const cutoff=setTimeout(stop,29000);
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) ||
        url.port || url.username || url.password || url.search || url.hash ||
        url.pathname !== '/functions/v1/v6-workgraph-projection') throw new Error('invalid upstream');
    url.pathname += '/events';
    const upstream=await fetch(url,{redirect:'error',signal:controller.signal,headers:{authorization:'Bearer '+token,accept:'text/event-stream'}});
    if (!upstream.ok || !upstream.body || !upstream.headers.get('content-type')?.startsWith('text/event-stream')) {
      return res.status(502).json({error:'source_unavailable'});
    }
    res.setHeader('Content-Type','text/event-stream; charset=utf-8');
    res.setHeader('X-Accel-Buffering','no');
    res.flushHeaders();
    for await (const chunk of upstream.body) { if (controller.signal.aborted) break; res.write(chunk); }
    if (!res.writableEnded) res.end();
  } catch {
    if (!res.headersSent) return res.status(502).json({error:'source_unavailable'});
    if (!res.writableEnded) res.end();
  } finally {
    clearTimeout(cutoff);
    res.off('close',stop);
  }
}
