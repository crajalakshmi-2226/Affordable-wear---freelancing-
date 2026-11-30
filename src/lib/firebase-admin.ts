import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;

  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url) {
      const require = createRequire(import.meta.url);
      const cfg = require('../../firebase-applet-config.json') as {
        projectId?: string;
      };
      if (cfg?.projectId) return cfg.projectId;
    }
  } catch {
    // Fall back to reading from workspace root
  }

  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      'utf8'
    );
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed?.projectId) return parsed.projectId;
  } catch {
    // Fall back to configured project ID
  }

  return 'prismatic-bison-5x4wp';
}

if (!getApps().length) {
  initializeApp({
    projectId: resolveFirebaseProjectId(),
  });
}

export const adminAuth = getAuth();
