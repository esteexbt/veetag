import preact from '@preact/preset-vite';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Connect, type Plugin } from 'vite';

/** Runs api/send.ts locally, the way the host does. */
function sponsor(): Plugin {
  // On your own computer, new throwaway test accounts pay the fees each time you start.
  process.env.SPONSOR_SEED ||= randomBytes(32).toString('hex');
  const handle: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url !== '/api/send' || req.method !== 'POST') return next();
    const { POST } = await import('./api/send.ts');
    let body = '';
    for await (const part of req) body += part;
    const answer = await POST(new Request('http://localhost/api/send', { method: 'POST', body, headers: { origin: req.headers.origin ?? '', host: req.headers.host ?? '' } }));
    res.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text());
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
