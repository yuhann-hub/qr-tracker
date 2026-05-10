# QR Campaign Tracker

A self-hosted web app to generate tracked QR codes for campaign URLs. Each QR code points to a unique tracking link on your server — when scanned, the click is logged and the user is redirected to your destination URL (e.g. an online booking page).

Use this to measure which media channels (Instagram, printed flyers, email, etc.) are driving the most traffic.

## Features

- Create campaigns with a name, media source, and destination URL
- Each campaign gets a unique tracking URL encoded as a QR code
- Tracks clicks: timestamp, IP address, device type
- Analytics dashboard per campaign (click counts, recent click log)
- Download print-ready QR PNG (600×600px)
- Delete campaigns and their click history
- Persistent SQLite database (no external DB required)

## Tech Stack

- **Backend:** Node.js, Express, better-sqlite3
- **QR generation:** `qrcode` npm package
- **Frontend:** Vanilla HTML/CSS/JS (no framework)
- **Database:** SQLite (file: `tracker.db`, auto-created on first run)

## Project Structure

```
qr-tracker/
├── server.js          # Express server — API routes, redirect/tracking, QR endpoint
├── package.json
├── tracker.db         # SQLite DB (auto-created, not committed)
└── public/
    ├── index.html     # Single-page UI shell
    ├── style.css      # Styles
    └── app.js         # Frontend logic (fetch API, render campaigns, modal, download)
```

## Setup

### Prerequisites

- Node.js 18+

### Install

```bash
git clone https://github.com/yuhann-hub/qr-tracker.git
cd qr-tracker
npm install
```

### Run locally

```bash
node server.js
# Open http://localhost:3000
```

### Run on a custom port

```bash
PORT=8080 node server.js
```

### Run on a live domain (important for production QR codes)

Set `BASE_URL` so generated QR codes and tracking URLs point to your real server, not localhost:

```bash
BASE_URL=https://yourdomain.com node server.js
```

> QR codes encode the `BASE_URL` at generation time. If you change `BASE_URL` later, existing QR codes will still point to the old URL. Always set it correctly before distributing QR codes.

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/campaigns` | List all campaigns with click counts |
| `POST` | `/api/campaigns` | Create a campaign |
| `GET` | `/api/campaigns/:id` | Get campaign detail + last 100 clicks |
| `DELETE` | `/api/campaigns/:id` | Delete campaign and its click data |
| `GET` | `/api/campaigns/:id/qr` | Get QR code as PNG (`?size=300`) |
| `GET` | `/r/:code` | Tracking redirect (logs click, redirects to destination) |

### Create campaign — request body

```json
{
  "name": "Book Appointment – Instagram",
  "source": "Instagram",
  "destination": "https://yourbookingportal.com/book"
}
```

## Database Schema

```sql
CREATE TABLE campaigns (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  source      TEXT NOT NULL,
  destination TEXT NOT NULL,
  code        TEXT NOT NULL UNIQUE,   -- 8-char nanoid, used in tracking URL
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE clicks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
  clicked_at  TEXT NOT NULL DEFAULT (datetime('now')),
  ip          TEXT,
  user_agent  TEXT,
  referrer    TEXT
);
```

## Deploying

Any Node.js host works (Railway, Render, Fly.io, a VPS, etc.). Key points:

- Set `BASE_URL` to your public domain before generating QR codes
- `tracker.db` is created in the project root — mount a persistent volume if your host resets the filesystem on deploy (e.g. Railway volumes, Fly.io volumes)
- No environment variables are required beyond `PORT` and `BASE_URL`

### Example: Railway

1. Push this repo to GitHub
2. Create a new Railway project from the repo
3. Add environment variable: `BASE_URL=https://your-app.up.railway.app`
4. Add a persistent volume mounted at `/app` (so `tracker.db` survives redeploys)

## Working with Claude Code

This project was built with Claude Code. To continue development in a new Claude Code session:

1. Clone the repo and open the project directory
2. Tell Claude: _"This is a QR campaign tracker — Node.js/Express backend in `server.js`, SQLite DB via better-sqlite3, vanilla JS frontend in `public/`. See README for full structure and API."_
3. Claude can then read, edit, and extend the code with full context

Suggested next features to ask Claude to implement:
- Daily/weekly click chart (Chart.js)
- CSV export of click data
- Password-protected admin UI
- UTM parameter passthrough to destination URL
- Bulk QR export as ZIP
