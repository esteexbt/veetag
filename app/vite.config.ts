import preact from '@preact/preset-vite';
import { defineConfig, type Connect, type Plugin } from 'vite';

/** Runs api/send.ts locally, the way the host does. */
function sponsor(): Plugin {
  const handle: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url !== '/api/send' || req.method !== 'POST') return next();
    const { POST } = await import('./api/send.ts');
    let body = '';
    for await (const part of req) body += part;
    const answer = await POST(new Request('http://localhost/api/send', { method: 'POST', body }));
    res.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text());
  };
  return {
    name: 'sponsor',
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}

export default defineConfig({ plugins: [preact(), sponsor()] });
