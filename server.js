'use strict';

const express = require('express');
const Database = require('better-sqlite3');
const QRCode = require('qrcode');
const { nanoid } = require('nanoid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

// ── Database ──────────────────────────────────────────────────────────────────

const db = new Database(path.join(__dirname, 'tracker.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS campaigns (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    source      TEXT    NOT NULL,
    destination TEXT    NOT NULL,
    code        TEXT    NOT NULL UNIQUE,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS clicks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
    clicked_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    ip          TEXT,
    user_agent  TEXT,
    referrer    TEXT
  );
`);

// ── Middleware ────────────────────────────────────────────────────────────────

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Redirect & tracking route ─────────────────────────────────────────────────

app.get('/r/:code', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE code = ?').get(req.params.code);
  if (!campaign) return res.status(404).send('Link not found.');

  db.prepare(`
    INSERT INTO clicks (campaign_id, ip, user_agent, referrer)
    VALUES (?, ?, ?, ?)
  `).run(
    campaign.id,
    req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress,
    req.headers['user-agent'] || null,
    req.headers['referer'] || null
  );

  res.redirect(302, campaign.destination);
});

// ── Campaign API ──────────────────────────────────────────────────────────────

// List all campaigns with click counts
app.get('/api/campaigns', (req, res) => {
  const campaigns = db.prepare(`
    SELECT c.*, COUNT(k.id) AS clicks
    FROM campaigns c
    LEFT JOIN clicks k ON k.campaign_id = c.id
    GROUP BY c.id
    ORDER BY c.created_at DESC
  `).all();

  // Attach tracking URL to each
  const result = campaigns.map(c => ({
    ...c,
    tracking_url: `${BASE_URL}/r/${c.code}`
  }));

  res.json(result);
});

// Get single campaign with recent clicks
app.get('/api/campaigns/:id', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Not found' });

  const clicks = db.prepare(`
    SELECT clicked_at, ip, user_agent, referrer
    FROM clicks WHERE campaign_id = ?
    ORDER BY clicked_at DESC
    LIMIT 100
  `).all(req.params.id);

  const total = db.prepare('SELECT COUNT(*) AS n FROM clicks WHERE campaign_id = ?').get(req.params.id).n;

  res.json({
    ...campaign,
    tracking_url: `${BASE_URL}/r/${campaign.code}`,
    total_clicks: total,
    recent_clicks: clicks
  });
});

// Create campaign
app.post('/api/campaigns', (req, res) => {
  const { name, source, destination } = req.body;
  if (!name || !source || !destination) {
    return res.status(400).json({ error: 'name, source, and destination are required.' });
  }

  // Basic URL validation
  try { new URL(destination); } catch {
    return res.status(400).json({ error: 'destination must be a valid URL.' });
  }

  const code = nanoid(8);
  db.prepare('INSERT INTO campaigns (name, source, destination, code) VALUES (?, ?, ?, ?)')
    .run(name, source, destination, code);

  const campaign = db.prepare('SELECT * FROM campaigns WHERE code = ?').get(code);
  res.status(201).json({ ...campaign, tracking_url: `${BASE_URL}/r/${code}` });
});

// Delete campaign
app.delete('/api/campaigns/:id', (req, res) => {
  const campaign = db.prepare('SELECT id FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Not found' });

  db.prepare('DELETE FROM clicks WHERE campaign_id = ?').run(req.params.id);
  db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Generate QR code PNG for a campaign
app.get('/api/campaigns/:id/qr', async (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Not found' });

  const trackingUrl = `${BASE_URL}/r/${campaign.code}`;
  const size = parseInt(req.query.size) || 300;

  try {
    const buffer = await QRCode.toBuffer(trackingUrl, {
      type: 'png',
      width: Math.min(Math.max(size, 100), 1000),
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' }
    });
    res.set('Content-Type', 'image/png');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'QR generation failed.' });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`QR Tracker running at ${BASE_URL}`);
});
