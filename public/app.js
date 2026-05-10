'use strict';

// ── Tab navigation ────────────────────────────────────────────────────────────

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'campaigns') loadCampaigns();
  });
});

// ── API helpers ───────────────────────────────────────────────────────────────

async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ── Load & render campaigns ───────────────────────────────────────────────────

async function loadCampaigns() {
  const list = document.getElementById('campaigns-list');
  list.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const campaigns = await api('GET', '/api/campaigns');
    if (!campaigns.length) {
      list.innerHTML = '<p class="empty-state">No campaigns yet. Create one using "+ New Campaign".</p>';
      return;
    }
    list.innerHTML = '';
    campaigns.forEach(c => list.appendChild(buildCard(c)));
  } catch (e) {
    list.innerHTML = `<p class="empty-state" style="color:#dc2626">${e.message}</p>`;
  }
}

function buildCard(c) {
  const card = document.createElement('div');
  card.className = 'campaign-card';
  card.innerHTML = `
    <div class="campaign-card-header">
      <h3>${esc(c.name)}</h3>
      <span class="badge">${esc(c.source)}</span>
    </div>
    <div class="qr-wrap">
      <img src="/api/campaigns/${c.id}/qr?size=160" alt="QR code for ${esc(c.name)}" loading="lazy">
    </div>
    <div class="campaign-meta">
      Destination: <strong>${esc(truncate(c.destination, 40))}</strong><br>
      Created: <strong>${formatDate(c.created_at)}</strong>
    </div>
    <div class="clicks-badge">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 3h6v6M10 14L21 3M21 21H3V3"/></svg>
      ${c.clicks} click${c.clicks !== 1 ? 's' : ''}
    </div>
    <div class="campaign-actions">
      <button class="btn ghost" onclick="showDetail(${c.id})">Details</button>
      <button class="btn ghost" onclick="downloadQR(${c.id}, '${esc(c.name)}')">Download QR</button>
      <button class="btn danger" onclick="deleteCampaign(${c.id})">Delete</button>
    </div>
  `;
  return card;
}

// ── New campaign form ─────────────────────────────────────────────────────────

document.getElementById('new-campaign-form').addEventListener('submit', async e => {
  e.preventDefault();
  const errEl = document.getElementById('form-error');
  errEl.classList.add('hidden');

  const name = document.getElementById('f-name').value.trim();
  const source = document.getElementById('f-source').value.trim();
  const destination = document.getElementById('f-dest').value.trim();

  try {
    await api('POST', '/api/campaigns', { name, source, destination });
    e.target.reset();
    // Switch to campaigns tab
    document.querySelector('[data-tab="campaigns"]').click();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
});

// ── Campaign detail modal ─────────────────────────────────────────────────────

async function showDetail(id) {
  const overlay = document.getElementById('modal-overlay');
  const content = document.getElementById('modal-content');
  overlay.classList.remove('hidden');
  content.innerHTML = '<p style="color:var(--muted)">Loading...</p>';

  try {
    const c = await api('GET', `/api/campaigns/${id}`);

    const clickRows = c.recent_clicks.length
      ? c.recent_clicks.map(r => `
          <tr>
            <td>${formatDateTime(r.clicked_at)}</td>
            <td>${esc(r.ip || '—')}</td>
            <td title="${esc(r.user_agent || '')}">${esc(truncate(deviceLabel(r.user_agent), 28))}</td>
          </tr>`).join('')
      : '<tr><td colspan="3" style="color:var(--muted);text-align:center;padding:.75rem">No clicks yet</td></tr>';

    content.innerHTML = `
      <h2>${esc(c.name)}</h2>
      <div class="stat-row">
        <div class="stat-box"><div class="num">${c.total_clicks}</div><div class="lbl">Total Clicks</div></div>
        <div class="stat-box"><div class="num">${esc(c.source)}</div><div class="lbl">Media / Source</div></div>
      </div>
      <div class="qr-large">
        <img src="/api/campaigns/${c.id}/qr?size=200" alt="QR code">
      </div>
      <div class="detail-section">
        <h3>Tracking URL</h3>
        <div class="tracking-url-box">${esc(c.tracking_url)}</div>
      </div>
      <div class="detail-section">
        <h3>Destination</h3>
        <div class="tracking-url-box">${esc(c.destination)}</div>
      </div>
      <div class="detail-section">
        <h3>Recent Clicks (last 100)</h3>
        <table class="clicks-table">
          <thead><tr><th>Time</th><th>IP</th><th>Device</th></tr></thead>
          <tbody>${clickRows}</tbody>
        </table>
      </div>
      <button class="btn ghost" onclick="downloadQR(${c.id}, '${esc(c.name)}')">Download QR PNG</button>
    `;
  } catch (err) {
    content.innerHTML = `<p style="color:#dc2626">${err.message}</p>`;
  }
}

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-overlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
});
function closeModal() { document.getElementById('modal-overlay').classList.add('hidden'); }

// ── Actions ───────────────────────────────────────────────────────────────────

async function deleteCampaign(id) {
  if (!confirm('Delete this campaign and all its click data?')) return;
  await api('DELETE', `/api/campaigns/${id}`);
  loadCampaigns();
}

function downloadQR(id, name) {
  const a = document.createElement('a');
  a.href = `/api/campaigns/${id}/qr?size=600`;
  a.download = `qr-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function truncate(str, n) {
  if (!str) return '';
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function formatDate(iso) {
  return new Date(iso + 'Z').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(iso) {
  return new Date(iso + 'Z').toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function deviceLabel(ua) {
  if (!ua) return 'Unknown';
  if (/iPhone|iPad/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}

// ── Init ──────────────────────────────────────────────────────────────────────

loadCampaigns();
