import { createRequire } from 'node:module';

export const config = {
  api: {
    bodyParser: false,
  },
};

const require = createRequire(import.meta.url);
const mod = require('./_handler.cjs');
const handler = mod.default || mod;

export default handler;
