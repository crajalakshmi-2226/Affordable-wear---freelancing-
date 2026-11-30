import type { Request, Response } from 'express';
import { createApiApp } from '../src/serverApp';

export const config = {
  api: {
    bodyParser: false,
  },
};

const app = createApiApp();

export default function handler(req: Request, res: Response) {
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  return app(req, res);
}
