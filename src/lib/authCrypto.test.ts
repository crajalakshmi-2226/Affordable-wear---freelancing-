import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmailVerificationToken,
  hashPassword,
  hashVerificationToken,
  isAuthorizedOwnerEmail,
  normalizeEnvEmail,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './authCrypto';

test('hashPassword and verifyPassword use scrypt safely', () => {
  const hash = hashPassword('TenkasiWear2026!');
  assert.notEqual(hash, 'TenkasiWear2026!');
  assert.equal(verifyPassword('TenkasiWear2026!', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('admin and customer session tokens are strictly isolated by role', () => {
  const adminToken = signSessionToken({
    sub: 1,
    email: 'owner@maisonverve.com',
    displayName: 'Atelier Owner',
    role: 'admin',
  });
  const customerToken = signSessionToken({
    sub: 42,
    email: 'claire@example.com',
    fullName: 'Claire Moreau',
    role: 'customer',
  });

  const parsedAdmin = verifySessionToken(adminToken, 'admin');
  assert.equal(parsedAdmin?.role, 'admin');
  assert.equal(parsedAdmin?.email, 'owner@maisonverve.com');

  // Cross-role rejection checks
  assert.equal(verifySessionToken(customerToken, 'admin'), null);
  assert.equal(verifySessionToken(adminToken, 'customer'), null);

  // Tampering rejection check
  const tampered = `${customerToken.slice(0, -4)}xxxx`;
  assert.equal(verifySessionToken(tampered, 'customer'), null);
});

test('email verification tokens match SHA-256 hash', () => {
  const { rawToken, tokenHash, expiresAt } = createEmailVerificationToken();
  assert.equal(hashVerificationToken(rawToken), tokenHash);
  assert.ok(expiresAt.getTime() > Date.now());
});

test('normalizeEnvEmail and isAuthorizedOwnerEmail enforce exact owner matching', () => {
  assert.equal(normalizeEnvEmail('  "Owner@Store.COM"  '), 'owner@store.com');
  assert.equal(isAuthorizedOwnerEmail('Owner@Store.com', '"owner@store.com"'), true);
  assert.equal(isAuthorizedOwnerEmail('customer@store.com', 'owner@store.com'), false);
  assert.equal(isAuthorizedOwnerEmail('', 'owner@store.com'), false);
  assert.equal(isAuthorizedOwnerEmail('owner@store.com', ''), false);
});
