'use strict';
/**
 * Customer self-service login: mobile number + 4-digit PIN.
 *  - Sessions are random bearer tokens (stored hashed). "Keep me logged in"
 *    sessions last customer_remember_days (sliding); others customer_session_hours.
 *  - 5 wrong PINs lock that number for 15 minutes.
 *  - Staff can issue a one-time PIN (valid 24 h) for customers who forgot theirs.
 *  - The card QR is a short-lived signed code, so screenshots stop working.
 */
const crypto = require('crypto');
const { hashSecret, verifySecret, DUMMY_HASH } = require('./auth');
const { HttpError, bad, now, randomToken, sha256 } = require('./util');
const settings = require('./settings');

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60000;
const TEMP_PIN_MS = 24 * 3600000;
const SCAN_BUCKET_MS = 5 * 60000;     // QR changes every 5 minutes …
const SCAN_GRACE_MS = 10 * 60000;     // … and a shown code still works for redeeming for a while
const WEAK_PINS = new Set(['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '1212', '0123', '9876']);

function validatePin(pin, phone) {
  const p = String(pin ?? '');
  if (!/^\d{4}$/.test(p)) throw bad('INVALID_PIN', 'PIN must be exactly 4 digits');
  if (WEAK_PINS.has(p) || (phone && phone.endsWith(p))) throw bad('WEAK_PIN', 'Please choose a less obvious PIN');
  return p;
}

function randomPin() {
  for (;;) {
    const p = String(crypto.randomInt(0, 10000)).padStart(4, '0');
    if (!WEAK_PINS.has(p)) return p;
  }
}

/* ---------------- sessions ---------------- */
async function createSession(db, customerId, { remember, userAgent }) {
  const s = await settings.get(db);
  const token = randomToken(32);
  const t = now();
  const ttl = remember ? s.customer_remember_days * 86400000 : s.customer_session_hours * 3600000;
  await db.tx(async (tx) => {
    if (s.customer_single_device) await tx.run('DELETE FROM customer_sessions WHERE customer_id = ?', [customerId]);
    await tx.run('DELETE FROM customer_sessions WHERE expires_at < ?', [t]);
    await tx.run(
      `INSERT INTO customer_sessions(token_hash, customer_id, created_at, expires_at, last_seen_at, remember, user_agent)
       VALUES(?,?,?,?,?,?,?)`,
      [sha256(token), customerId, t, t + ttl, t, remember ? 1 : 0, String(userAgent || '').slice(0, 200)]
    );
    // keep at most 5 phones per customer
    const extra = await tx.all(
      'SELECT token_hash FROM customer_sessions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100 OFFSET 5',
      [customerId]
    );
    for (const e of extra) await tx.run('DELETE FROM customer_sessions WHERE token_hash = ?', [e.token_hash]);
  });
  return { token, expires_at: t + ttl, remember: !!remember };
}

function bearer(req) {
  const h = String(req.headers.authorization || '');
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

function requireCustomer(db) {
  return async (req, _res, next) => {
    try {
      const token = bearer(req);
      if (!token || token.length > 100) throw new HttpError(401, 'LOGIN_REQUIRED', 'Please log in');
      const th = sha256(token);
      const row = await db.get(
        'SELECT customer_id, expires_at, remember, last_seen_at FROM customer_sessions WHERE token_hash = ?',
        [th]
      );
      const t = now();
      if (!row || row.expires_at <= t) {
        if (row) await db.run('DELETE FROM customer_sessions WHERE token_hash = ?', [th]);
        throw new HttpError(401, 'SESSION_EXPIRED', 'You were logged out. Please log in again.');
      }
      // Sliding expiry for "keep me logged in", refreshed at most hourly.
      if (row.remember && t - (row.last_seen_at || 0) > 3600000) {
        const s = await settings.get(db);
        await db.run('UPDATE customer_sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?',
          [t, t + s.customer_remember_days * 86400000, th]);
      }
      req.customerId = row.customer_id;
      req.customerSession = th;
      next();
    } catch (e) { next(e); }
  };
}

/* ---------------- PIN login ---------------- */
async function login(db, { phone, pin }) {
  const c = await db.get(
    'SELECT id, pin_hash, temp_pin_hash, temp_pin_expires, pin_fails, pin_locked_until FROM customers WHERE phone = ?',
    [phone]
  );
  const t = now();
  if (!c) {
    verifySecret(String(pin), DUMMY_HASH); // same timing as a real check
    throw new HttpError(401, 'BAD_LOGIN', 'Wrong mobile number or PIN');
  }
  if (c.pin_locked_until && c.pin_locked_until > t) {
    const mins = Math.ceil((c.pin_locked_until - t) / 60000);
    throw new HttpError(429, 'LOCKED', `Too many wrong PINs. Try again in ${mins} min, or ask at the counter.`);
  }
  const tempValid = c.temp_pin_hash && c.temp_pin_expires > t;
  if (!c.pin_hash && !tempValid) {
    throw new HttpError(403, 'NO_PIN', 'This card has no PIN yet. Ask at the counter for a one-time PIN.');
  }
  const okPin = c.pin_hash && verifySecret(String(pin), c.pin_hash);
  const okTemp = !okPin && tempValid && verifySecret(String(pin), c.temp_pin_hash);
  if (!okPin && !okTemp) {
    const fails = (c.pin_fails || 0) + 1;
    if (fails >= MAX_FAILS) {
      await db.run('UPDATE customers SET pin_fails = 0, pin_locked_until = ? WHERE id = ?', [t + LOCK_MS, c.id]);
      throw new HttpError(429, 'LOCKED', 'Too many wrong PINs. Try again in 15 min, or ask at the counter.');
    }
    await db.run('UPDATE customers SET pin_fails = ? WHERE id = ?', [fails, c.id]);
    throw new HttpError(401, 'BAD_LOGIN', `Wrong mobile number or PIN (${MAX_FAILS - fails} tries left)`);
  }
  if (okTemp) {
    // The one-time PIN becomes their PIN; the app then asks them to pick their own.
    await db.run(
      'UPDATE customers SET pin_hash = temp_pin_hash, temp_pin_hash = NULL, temp_pin_expires = NULL, pin_fails = 0, pin_locked_until = NULL WHERE id = ?',
      [c.id]
    );
  } else {
    await db.run('UPDATE customers SET pin_fails = 0, pin_locked_until = NULL WHERE id = ?', [c.id]);
  }
  return { customerId: c.id, mustSetPin: !!okTemp };
}

async function setPin(db, customerId, { current, pin, phone, requireCurrent = true }) {
  const p = validatePin(pin, phone);
  if (requireCurrent) {
    const c = await db.get('SELECT pin_hash FROM customers WHERE id = ?', [customerId]);
    if (c.pin_hash && !verifySecret(String(current ?? ''), c.pin_hash)) {
      throw new HttpError(403, 'BAD_CURRENT', 'Current PIN is wrong');
    }
  }
  await db.run(
    'UPDATE customers SET pin_hash = ?, temp_pin_hash = NULL, temp_pin_expires = NULL, pin_fails = 0, pin_locked_until = NULL WHERE id = ?',
    [hashSecret(p), customerId]
  );
}

/** Staff action: one-time PIN for a customer who forgot theirs (or was registered at the counter). */
async function issueTempPin(db, customerId) {
  const pin = randomPin();
  const exp = now() + TEMP_PIN_MS;
  const r = await db.run(
    'UPDATE customers SET pin_hash = NULL, temp_pin_hash = ?, temp_pin_expires = ?, pin_fails = 0, pin_locked_until = NULL WHERE id = ?',
    [hashSecret(pin), exp, customerId]
  );
  if (!r.changes) throw new HttpError(404, 'NOT_FOUND', 'Customer not found');
  await db.run('DELETE FROM customer_sessions WHERE customer_id = ?', [customerId]);
  return { pin, expires_at: exp };
}

/* ---------------- short-lived signed QR ---------------- */
let secretCache = null;
async function scanSecret(db) {
  if (secretCache) return secretCache;
  let row = await db.get("SELECT value FROM settings WHERE key = 'qr_secret'");
  if (!row) {
    await db.run("INSERT INTO settings(key, value) VALUES('qr_secret', ?) ON CONFLICT(key) DO NOTHING", [randomToken(32)]);
    row = await db.get("SELECT value FROM settings WHERE key = 'qr_secret'");
  }
  secretCache = row.value;
  return secretCache;
}
const sign = (secret, id, exp) => crypto.createHmac('sha256', secret).update(`${id}.${exp}`).digest('base64url').slice(0, 16);

async function makeScanCode(db, customerId) {
  const secret = await scanSecret(db);
  // Stable within a 5-minute window so the QR doesn't flicker; valid until the end of the next window.
  const exp = (Math.floor(now() / SCAN_BUCKET_MS) + 2) * SCAN_BUCKET_MS;
  return { code: `MD1.${Number(customerId).toString(36)}.${exp.toString(36)}.${sign(secret, customerId, exp)}`, expires_at: exp };
}

const SCAN_RE = /^MD1\.([0-9a-z]{1,12})\.([0-9a-z]{6,12})\.([A-Za-z0-9_-]{16})$/;
const looksLikeScanCode = (s) => SCAN_RE.test(String(s || '').trim());

/** → { id, expired } for a correctly signed code, or null if forged/garbled. */
async function readScanCode(db, code, graceMs = 0) {
  const m = String(code || '').trim().match(SCAN_RE);
  if (!m) return null;
  const id = parseInt(m[1], 36);
  const exp = parseInt(m[2], 36);
  const secret = await scanSecret(db);
  const expected = sign(secret, id, exp);
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(m[3]))) return null;
  return { id, expired: now() > exp + graceMs };
}

module.exports = {
  validatePin, createSession, requireCustomer, login, setPin, issueTempPin,
  makeScanCode, readScanCode, looksLikeScanCode, scanSecret, SCAN_GRACE_MS,
};
