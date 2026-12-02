import assert from 'node:assert/strict';
import test from 'node:test';
import {
  app,
  auth,
  firebaseConfig,
  googleAuthProvider,
  isFirebaseConfigured,
  isTemporaryVercelPreviewHost,
  PRODUCTION_STORE_HOST,
} from './firebase';
import { adminAuth } from './firebase-admin';

test('Firebase web app and Admin SDK share the affordable-wear project configuration', () => {
  assert.equal(isFirebaseConfigured, true);
  assert.equal(firebaseConfig.projectId, 'affordable-wear');
  assert.equal(firebaseConfig.authDomain, 'affordable-wear.firebaseapp.com');
  assert.equal(app?.options.projectId, 'affordable-wear');
  assert.equal(auth?.app.name, '[DEFAULT]');
  assert.equal(auth?.app.options.projectId, 'affordable-wear');
  assert.ok(googleAuthProvider);
  assert.equal(adminAuth.app.options.projectId, 'affordable-wear');
});

test('isTemporaryVercelPreviewHost distinguishes temporary preview URLs from production host', () => {
  assert.equal(isTemporaryVercelPreviewHost(PRODUCTION_STORE_HOST), false);
  assert.equal(isTemporaryVercelPreviewHost('localhost'), false);
  assert.equal(
    isTemporaryVercelPreviewHost('affordable-wears-git-main-team.vercel.app'),
    true
  );
});
