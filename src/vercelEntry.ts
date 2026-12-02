import type { Request, Response } from 'express';
import { createApiApp } from './serverApp';

export function normalizeVercelApiUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl || '/', 'http://localhost');
  const awPath = parsed.searchParams.get('__aw_path');
  parsed.searchParams.delete('__aw_path');
  const qs = parsed.searchParams.toString();
  const suffix = qs ? `?${qs}` : '';

  if (awPath !== null) {
    const cleanPath = awPath.replace(/^\/+/, '');
    return `/api/${cleanPath}${suffix}`;
  }
  if (
    parsed.pathname === '/api/index' ||
    parsed.pathname === '/api/index.cjs'
  ) {
    return `/api${suffix}`;
  }
  if (!parsed.pathname.startsWith('/api')) {
    return `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${suffix}`;
  }
  return `${parsed.pathname}${suffix}`;
}

export const config = {
  api: {
    bodyParser: false,
  },
};

const app = createApiApp();

export default function handler(req: Request, res: Response): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once('finish', done);
    res.once('close', done);

    try {
      req.url = normalizeVercelApiUrl(req.url || '/api');
      app(req, res);
    } catch (err) {
      console.error('Vercel API handler error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal API gateway error.' });
      } else {
        res.end();
      }
      done();
    }
  });
}
