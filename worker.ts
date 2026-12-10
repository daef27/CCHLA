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
      return fetch(new Request(url, request));
    }

    return env.ASSETS.fetch(request);
  },
};
