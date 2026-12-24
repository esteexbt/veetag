import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { type Connect, defineConfig, type Plugin } from 'vite';

/** Runs the api folder locally, the way the host does. */
function sponsor(): Plugin {
  // On your own computer, new throwaway test accounts pay the fees each time you start.
  process.env.SPONSOR_SEED ||= randomBytes(32).toString('hex');
  const services: Record<
    string,
    () => Promise<{ GET: () => Response | Promise<Response>; POST: (request: Request) => Promise<Response> }>
  > = {
    '/api/send': () => import('./api/send.ts'),
    '/api/ring': () => import('./api/ring.ts'),
    '/api/purse': () => import('./api/purse.ts'),
    '/api/try': () => import('./api/try.ts'),
  };
  const handle: Connect.NextHandleFunction = async (req, res, next) => {
    const service = services[req.url ?? ''];
    if (!service) return next();
    const { GET, POST } = await service();
    let body = '';
    for await (const part of req) body += part;
    const { origin, host = '' } = req.headers;
    const headers = { host, ...(origin && { origin }) };
    const ask = () => new Request(`http://localhost${req.url}`, { method: 'POST', body, headers });
    const answer = req.method === 'POST' ? await POST(ask()) : await GET();
    res.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? 'text/plain' });
    res.end(await answer.text());
  };
  return {
    name: 'sponsor',
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer(server) {
      // The same browser rules as the real site, so the tests catch anything they break.
      const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8'));
      server.middlewares.use((_, res, next) => {
        for (const { key, value } of headers[0].headers) res.setHeader(key, value);
        next();
      });
      server.middlewares.use(handle);
    },
  };
}

export default defineConfig({ plugins: [preact(), sponsor()] });
