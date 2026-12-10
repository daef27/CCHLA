interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  BACKEND_URL?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isBackendRequest = url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/');

    if (isBackendRequest) {
      if (!env.BACKEND_URL) {
        return Response.json({ error: 'Backend URL is not configured.' }, { status: 503 });
      }

      const backendOrigin = new URL(env.BACKEND_URL);
      url.protocol = backendOrigin.protocol;
      url.host = backendOrigin.host;
      try {
        const backendRequest = new Request(url, {
          method: request.method,
          headers: request.headers,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
          signal: AbortSignal.timeout(30_000),
        });
        return await fetch(backendRequest);
      } catch (error) {
        console.error('Backend proxy request failed', {
          pathname: url.pathname,
          error: error instanceof Error ? error.message : String(error),
        });
        return Response.json(
          { error: 'O servidor backend está indisponível.' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
