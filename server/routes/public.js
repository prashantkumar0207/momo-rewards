'use strict';
const express = require('express');
const QRCode = require('qrcode');
const settings = require('../settings');
const loyalty = require('../loyalty');
const cauth = require('../customerAuth');
const { rateLimit } = require('../security');
const { HttpError, bad, normalizePhone, cleanName } = require('../util');

const baseUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

module.exports = function publicRoutes(db) {
  const r = express.Router();
  const joinLimit = rateLimit({ windowMs: 60 * 60000, max: 15, message: 'Too many sign-ups from this network. Please ask at the counter.' });
  const loginLimit = rateLimit({ windowMs: 15 * 60000, max: 30, message: 'Too many login attempts from this network. Please wait 15 minutes.' });
  const meLimit = rateLimit({ windowMs: 60000, max: 90 });
  const qrLimit = rateLimit({ windowMs: 60000, max: 120 });
  const requireCustomer = cauth.requireCustomer(db);
  const ua = (req) => req.headers['user-agent'];

  r.get('/api/public/config', async (_req, res) => {
    res.json(settings.publicView(await settings.get(db)));
  });

  /* ---------- join: name + mobile + PIN ---------- */
  r.post('/api/public/join', joinLimit, async (req, res) => {
    const s = await settings.get(db);
    if (!s.allow_self_signup) throw new HttpError(403, 'SIGNUP_CLOSED', 'Please ask at the counter to join');
    const name = cleanName(req.body?.name);
    const phone = normalizePhone(req.body?.phone);
    if (!name) throw bad('INVALID_NAME', 'Please enter your name');
    if (!phone) throw bad('INVALID_PHONE', 'Please enter a valid 10-digit mobile number');
    const pin = cauth.validatePin(req.body?.pin, phone);
    if (req.body?.consent !== true) throw bad('CONSENT_REQUIRED', 'Please agree to the terms to join');
    const c = await loyalty.createCustomer(db, { name, phone, source: 'self' });
    await cauth.setPin(db, c.id, { pin, phone, requireCurrent: false });
    const sess = await cauth.createSession(db, c.id, { remember: req.body?.remember === true, userAgent: ua(req) });
    res.status(201).json(sess);
  });

  /* ---------- log in again on any phone ---------- */
  r.post('/api/public/login', loginLimit, async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    if (!phone) throw bad('INVALID_PHONE', 'Please enter a valid 10-digit mobile number');
    if (!/^\d{4}$/.test(String(req.body?.pin ?? ''))) throw bad('INVALID_PIN', 'PIN must be 4 digits');
    const out = await cauth.login(db, { phone, pin: String(req.body.pin) });
    const sess = await cauth.createSession(db, out.customerId, { remember: req.body?.remember === true, userAgent: ua(req) });
    res.json({ ...sess, must_set_pin: out.mustSetPin });
  });

  /* ---------- old card links (before PINs existed): set a PIN once ---------- */
  r.post('/api/public/claim', loginLimit, async (req, res) => {
    const token = String(req.body?.card_token || '');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) throw new HttpError(404, 'NOT_FOUND', 'Card not found');
    const c = await db.get('SELECT id, phone, pin_hash FROM customers WHERE card_token = ?', [token]);
    if (!c) throw new HttpError(404, 'NOT_FOUND', 'Card not found');
    if (c.pin_hash) throw new HttpError(409, 'PIN_ALREADY_SET', 'This card already has a PIN. Please log in.');
    const pin = cauth.validatePin(req.body?.pin, c.phone);
    await cauth.setPin(db, c.id, { pin, phone: c.phone, requireCurrent: false });
    const sess = await cauth.createSession(db, c.id, { remember: req.body?.remember === true, userAgent: ua(req) });
    res.json({ ...sess, phone: c.phone });
  });

  /* ---------- the logged-in customer's card ---------- */
  r.get('/api/public/me', meLimit, requireCustomer, async (req, res) => {
    const c = await db.get(
      `SELECT id, code, phone, name, stamps, rewards_available, total_plates, total_rewards_redeemed, blocked,
              created_at, last_visit_at FROM customers WHERE id = ?`,
      [req.customerId]
    );
    if (!c) throw new HttpError(401, 'SESSION_EXPIRED', 'Please log in again');
    const s = await settings.get(db);
    const history = await db.all(
      `SELECT type, plates, rewards_earned, rewards_redeemed, created_at FROM transactions
        WHERE customer_id = ? AND voided = 0 ORDER BY id DESC LIMIT 15`,
      [c.id]
    );
    const phones = (await db.get('SELECT COUNT(*) AS n FROM customer_sessions WHERE customer_id = ? AND expires_at > ?', [c.id, Date.now()])).n;
    const sess = await db.get('SELECT expires_at, remember FROM customer_sessions WHERE token_hash = ?', [req.customerSession]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      shop: settings.publicView(s),
      customer: {
        name: c.name,
        code: c.code,
        phone_masked: `${c.phone.slice(0, 2)}******${c.phone.slice(-2)}`,
        stamps: Math.min(c.stamps, s.stamps_required),
        rewards_available: c.rewards_available,
        total_plates: c.total_plates,
        total_rewards_redeemed: c.total_rewards_redeemed,
        blocked: !!c.blocked,
        member_since: c.created_at,
        last_visit_at: c.last_visit_at,
      },
      history,
      scan: await cauth.makeScanCode(db, c.id),
      session: { expires_at: sess?.expires_at, remember: !!sess?.remember, phones },
    });
  });

  r.post('/api/public/me/pin', loginLimit, requireCustomer, async (req, res) => {
    const c = await db.get('SELECT phone FROM customers WHERE id = ?', [req.customerId]);
    await cauth.setPin(db, req.customerId, { current: req.body?.current, pin: req.body?.pin, phone: c.phone });
    res.json({ ok: true });
  });

  r.post('/api/public/me/logout', requireCustomer, async (req, res) => {
    await db.run('DELETE FROM customer_sessions WHERE token_hash = ?', [req.customerSession]);
    res.json({ ok: true });
  });

  r.post('/api/public/me/logout-all', requireCustomer, async (req, res) => {
    await db.run('DELETE FROM customer_sessions WHERE customer_id = ?', [req.customerId]);
    res.json({ ok: true });
  });

  r.get('/qr.svg', qrLimit, async (req, res) => {
    const data = String(req.query.d || '');
    if (!data || data.length > 300) throw bad('INVALID_QR', 'Bad QR data');
    const svg = await QRCode.toString(data, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1d1410', light: '#ffffff' } });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  });

  return r;
};

module.exports.baseUrl = baseUrl;
