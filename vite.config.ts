import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import { handleSubmission, type Deps } from './src/server/handler';
import { parseMemberNumberMode } from './src/shared/fields';

/**
 * Dev-only stand-in for a club's Apps Script web app. It runs the real
 * handleSubmission() with in-memory storage, so the demo exercises the same
 * validation, honeypot, rate-limit and sanitising code that runs in Apps Script.
 *
 *   POST /mock-exec?memberNumber=optional   submit (the query sets the club's mode)
 *   GET  /mock-exec/records                 rows stored so far (for tests)
 *   POST /mock-exec/reset                   clear rows and cache
 */
function mockAppsScript(): Plugin {
  let records: Record<string, unknown>[] = [];
  let cache = new Map<string, string>();

  const send = (res: ServerResponse, status: number, data: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(JSON.stringify(data));
  };

  const readBody = (req: IncomingMessage) =>
    new Promise<string>((resolve) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => resolve(body));
    });

  return {
    name: 'mock-apps-script',
    configureServer(server) {
      server.middlewares.use('/mock-exec', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/records') return send(res, 200, records);
        if (url.pathname === '/reset') {
          records = [];
          cache = new Map();
          return send(res, 200, { ok: true });
        }
        if (req.method !== 'POST') return send(res, 200, { ok: true, service: 'next-of-kin (mock)' });

        const deps: Deps = {
          config: {
            clubName: 'Demo club',
            turnstileSecret: 'mock-secret',
            allowedHostnames: [],
            memberNumberMode: parseMemberNumberMode(url.searchParams.get('memberNumber')),
            notifyEmail: '',
          },
          now: () => new Date(),
          // Cloudflare's test site keys return a dummy token; accept any token here.
          verifyTurnstile: (token) => ({ success: token.length > 0, hostname: 'localhost' }),
          cache: { get: (k) => cache.get(k) ?? null, put: (k, v) => void cache.set(k, v) },
          withLock: (fn) => fn(),
          appendRecord: (r) => void records.push(r),
          hash: (v) => v,
          log: (m) => server.config.logger.info(`[mock-exec] ${m}`),
        };
        send(res, 200, handleSubmission(await readBody(req), deps));
      });
    },
  };
}

export default defineConfig({
  plugins: [mockAppsScript()],
  server: { open: '/demo/' },
});
