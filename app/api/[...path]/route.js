export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function handle(request) {
  if (process.env.VERCEL && !process.env.DATABASE_URL?.trim()) {
    return Response.json('Hosted complaint storage is unavailable.', {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    });
  }
  try {
    const { serveApi } = await import('../../../server/api.mjs');
    return await serveApi(request);
  } catch (error) {
    console.error('Pramaan API initialization failed:', error.name);
    return Response.json('Pramaan is temporarily unavailable.', {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    });
  }
}

export { handle as GET, handle as POST };
