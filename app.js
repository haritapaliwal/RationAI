/**
 * RationAI — Main Application Logic
 * ─────────────────────────────────
 * ⚙️  CONFIGURATION: Replace the placeholder values below with your actual API keys.
 *
 * 1. Gemini API key → https://aistudio.google.com/app/apikey
 *    (Free — no credit card needed)
// Configuration is now securely loaded via env.js

/* ─────────────────────────────────────────────────────────
   APP STATE
───────────────────────────────────────────────────────── */
const state = {
  districts: [],
  godowns: [],
  selectedDistrict: null,
  activeTab: 'dashboard',
  map: null,
  markers: [],
  chatHistory: [],
  isChatLoading: false,
};

/* ─────────────────────────────────────────────────────────
   INIT
───────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  initNavTabs();
  renderDashboard();
  initForecastTab();
  initFraudTab();
  initChatTab();
  initReportsTab();
  loadGoogleMaps();
});

async function loadData() {
  try {
    const [dRes, gRes] = await Promise.all([
      fetch('./data/districts.json'),
      fetch('./data/godowns.json'),
    ]);
    state.districts = await dRes.json();
    state.godowns = await gRes.json();
  } catch (e) {
    console.error('Failed to load data:', e);
  }
}

/* ─────────────────────────────────────────────────────────
   NAV TABS
───────────────────────────────────────────────────────── */
function initNavTabs() {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.tab;
      switchTab(id);
    });
  });
}

function switchTab(id) {
  state.activeTab = id;

  // Update buttons
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === id);
  });

  // Update panels
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${id}`);
  });
}

/* ─────────────────────────────────────────────────────────
   DASHBOARD — Sidebar + Map
───────────────────────────────────────────────────────── */
function renderDashboard() {
  renderSummaryStats();
  renderGodownList();
  renderDistrictList();
}

function getStatus(d) {
  const r = d.stockTonnes / d.lastMonthConsumption;
  if (r >= 1.2) return 'green';
  if (r >= 0.8) return 'yellow';
  return 'red';
}

function getDays(d) {
  return Math.round((d.stockTonnes / d.lastMonthConsumption) * 30);
}

function renderSummaryStats() {
  const red = state.districts.filter((d) => getStatus(d) === 'red').length;
  const yellow = state.districts.filter((d) => getStatus(d) === 'yellow').length;
  const green = state.districts.filter((d) => getStatus(d) === 'green').length;

  document.getElementById('count-red').textContent = red;
  document.getElementById('count-yellow').textContent = yellow;
  document.getElementById('count-green').textContent = green;

  // Header pills
  document.getElementById('header-critical').textContent = `${red} Critical`;
  document.getElementById('header-ok').textContent = `${green} Adequate`;
}

function renderGodownList() {
  const list = document.getElementById('godown-list');
  if (!list) return;
  list.innerHTML = '';

  state.godowns.forEach((g) => {
    const pct = Math.round((g.currentStock / g.capacity) * 100);
    
    let colorVar = 'var(--green)';
    if (pct < 30) colorVar = 'var(--red)';
    else if (pct < 55) colorVar = 'var(--yellow)';
    else if (pct < 75) colorVar = 'var(--purple)';

    const item = document.createElement('div');
    item.className = 'godown-card';
    item.innerHTML = `
      <div class="flex-between">
        <div>
          <div class="godown-name">${g.name}</div>
          <div class="godown-state">${g.state}</div>
        </div>
        <span style="font-size:12px;color:${colorVar};font-weight:600">${pct}%</span>
      </div>
      <div class="capacity-bar-track"><div class="capacity-bar-fill" style="width:${pct}%;background:${colorVar}"></div></div>
      <div class="godown-stats">
        <span>${g.currentStock.toLocaleString('en-IN')} T</span>
        <span>Cap: ${g.capacity.toLocaleString('en-IN')} T</span>
      </div>
    `;
    list.appendChild(item);
  });
}

function renderDistrictList() {
  const list = document.getElementById('district-list');
  list.innerHTML = '';

  // Sort: red first, then yellow, then green
  const sorted = [...state.districts].sort((a, b) => {
    const order = { red: 0, yellow: 1, green: 2 };
    return order[getStatus(a)] - order[getStatus(b)];
  });

  sorted.forEach((d) => {
    const status = getStatus(d);
    const days = getDays(d);
    const item = document.createElement('div');
    item.className = 'district-item';
    item.dataset.id = d.id;
    item.innerHTML = `
      <div class="district-item-left">
        <div class="status-dot ${status}"></div>
        <div>
          <div class="district-name">${d.name}</div>
          <div class="district-state">${d.state}</div>
        </div>
      </div>
      <span class="district-stock-label ${status}">${days}d</span>
    `;
    item.addEventListener('click', () => selectDistrict(d));
    list.appendChild(item);
  });
}

function selectDistrict(d) {
  state.selectedDistrict = d;

  // Highlight sidebar item
  document.querySelectorAll('.district-item').forEach((el) => {
    el.classList.toggle('selected', el.dataset.id === d.id);
  });

  // Pan map
  if (state.map) {
    state.map.panTo({ lat: d.coordinates.lat, lng: d.coordinates.lng });
    state.map.setZoom(8);
  }

  showDistrictInfoCard(d);
}

function showDistrictInfoCard(d) {
  const status = getStatus(d);
  const days = getDays(d);
  const pct = Math.round((d.stockTonnes / d.capacityTonnes) * 100);
  const ratio = d.stockTonnes / d.lastMonthConsumption;
  const changeLabel = ratio >= 1 ? `+${((ratio - 1) * 100).toFixed(0)}% surplus` : `-${((1 - ratio) * 100).toFixed(0)}% deficit`;

  const card = document.getElementById('district-info-card');
  card.innerHTML = `
    <button class="info-card-close" onclick="closeInfoCard()">✕</button>
    <div class="info-card-header">
      <div>
        <div class="info-card-title">${d.name}</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${d.state} • ${d.shopCount} ration shops</div>
      </div>
      <span class="status-badge ${status}">${status === 'red' ? '🔴 Critical' : status === 'yellow' ? '🟡 Warning' : '🟢 Adequate'}</span>
    </div>
    <div class="info-metrics">
      <div class="metric-box">
        <div class="metric-val" style="color:var(--text-primary)">${(d.stockTonnes / 1000).toFixed(1)}K</div>
        <div class="metric-label">Stock (T)</div>
      </div>
      <div class="metric-box">
        <div class="metric-val" style="color:${status === 'red' ? 'var(--red)' : status === 'yellow' ? 'var(--yellow)' : 'var(--green)'}">${days}</div>
        <div class="metric-label">Days Left</div>
      </div>
      <div class="metric-box">
        <div class="metric-val" style="color:var(--text-primary)">${(d.beneficiaries / 100000).toFixed(1)}L</div>
        <div class="metric-label">Beneficiaries</div>
      </div>
    </div>
    <div class="stock-bar-wrap">
      <div class="stock-bar-label">
        <span>Storage Utilization</span>
        <span>${pct}%</span>
      </div>
      <div class="stock-bar-track">
        <div class="stock-bar-fill" style="width:${pct}%; background: var(--${status === 'red' ? 'red' : status === 'yellow' ? 'yellow' : 'green'})"></div>
      </div>
    </div>
    <div style="margin-bottom:12px;font-size:12px;color:var(--text-secondary)">
      <span>📅 Season: <b>${d.season}</b></span> &nbsp;|&nbsp;
      <span>🌧 Rainfall: <b>${d.rainfall}</b></span><br>
      <span style="margin-top:4px;display:block">🚶 Migration: ${d.migrationStatus}</span>
    </div>
    <button class="btn-predict" onclick="quickForecast('${d.id}')">
      🤖 Run AI Demand Forecast
    </button>
  `;
  card.classList.add('visible');
}

function closeInfoCard() {
  document.getElementById('district-info-card').classList.remove('visible');
  document.querySelectorAll('.district-item').forEach((el) => el.classList.remove('selected'));
}

function quickForecast(districtId) {
  const d = state.districts.find((x) => x.id === districtId);
  if (!d) return;
  switchTab('forecast');
  setTimeout(() => {
    const sel = document.getElementById('forecast-district-select');
    if (sel) {
      sel.value = d.id;
      runForecast(d);
    }
  }, 100);
}

/* ─────────────────────────────────────────────────────────
   GOOGLE MAPS
───────────────────────────────────────────────────────── */
function loadGoogleMaps() {
  const key = window.RATIONAI_CONFIG?.MAPS_API_KEY;
  if (!key || key === 'YOUR_MAPS_API_KEY_HERE') {
    document.getElementById('google-map').innerHTML = `
      <div class="map-placeholder">
        <div class="icon">🗺️</div>
        <div>
          <strong style="color:var(--yellow);font-size:15px">Loading District Map...</strong>
          <p style="margin-top:8px;color:var(--text-secondary)">Connecting to national mapping service.</p>
        </div>
      </div>
    `;
    return;
  }

  const script = document.createElement('script');
  script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&callback=initMap`;
  script.async = true;
  script.defer = true;
  document.head.appendChild(script);
}

window.initMap = function () {
  const mapEl = document.getElementById('google-map');
  mapEl.innerHTML = ''; // clear placeholder

  state.map = new google.maps.Map(mapEl, {
    center: { lat: 23.5, lng: 80.0 },
    zoom: 5,
    styles: DARK_MAP_STYLES,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    zoomControlOptions: {
      position: google.maps.ControlPosition.RIGHT_CENTER,
    },
  });

  renderMapMarkers();
};

function renderMapMarkers() {
  // Clear existing
  state.markers.forEach((m) => m.setMap(null));
  state.markers = [];

  state.districts.forEach((d) => {
    const status = getStatus(d);
    const days = getDays(d);
    const color = status === 'red' ? '#ef4444' : status === 'yellow' ? '#f59e0b' : '#22c55e';
    const glowColor = status === 'red' ? '#ef444466' : status === 'yellow' ? '#f59e0b66' : '#22c55e66';

    const svgIcon = `
      <svg width="48" height="56" viewBox="0 0 48 56" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glow-${d.id}">
            <feGaussianBlur stdDeviation="3" result="glow"/>
            <feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <circle cx="24" cy="22" r="18" fill="${color}" fill-opacity="0.9"
          stroke="white" stroke-width="2" filter="url(#glow-${d.id})"/>
        <circle cx="24" cy="22" r="14" fill="${glowColor}"/>
        <text x="24" y="27" font-size="12" font-family="Inter,sans-serif"
          font-weight="700" fill="white" text-anchor="middle">${days}d</text>
        <line x1="24" y1="40" x2="24" y2="52" stroke="${color}" stroke-width="2" opacity="0.6"/>
      </svg>
    `;

    const icon = {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svgIcon),
      scaledSize: new google.maps.Size(48, 56),
      anchor: new google.maps.Point(24, 52),
    };

    const marker = new google.maps.Marker({
      position: { lat: d.coordinates.lat, lng: d.coordinates.lng },
      map: state.map,
      icon,
      title: `${d.name} — ${days} days of stock`,
      animation: status === 'red' ? google.maps.Animation.BOUNCE : null,
    });

    marker.addListener('click', () => selectDistrict(d));
    state.markers.push(marker);

    // Stop bouncing after 3s
    if (status === 'red') {
      setTimeout(() => marker.setAnimation(null), 3000);
    }
  });

  // Godown markers
  state.godowns.forEach((g) => {
    const svgG = `
      <svg width="36" height="36" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
        <rect x="4" y="4" width="28" height="28" rx="6" fill="#1e293b" stroke="#8b5cf6" stroke-width="1.5"/>
        <text x="18" y="24" font-size="16" text-anchor="middle">📦</text>
      </svg>
    `;
    const marker = new google.maps.Marker({
      position: { lat: g.coordinates.lat, lng: g.coordinates.lng },
      map: state.map,
      icon: {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svgG),
        scaledSize: new google.maps.Size(36, 36),
      },
      title: `${g.name} — ${g.currentStock.toLocaleString('en-IN')}T`,
    });

    const iw = new google.maps.InfoWindow({
      content: `
        <div style="background:#0d1424;color:#f1f5f9;padding:12px;border-radius:8px;min-width:180px;font-family:Inter,sans-serif">
          <strong style="font-size:14px">${g.name}</strong>
          <div style="font-size:12px;color:#94a3b8;margin-top:4px">${g.state}</div>
          <div style="margin-top:8px;font-size:12px">
            <span style="color:#8b5cf6">Stock:</span> <b>${g.currentStock.toLocaleString('en-IN')}T</b> / ${g.capacity.toLocaleString('en-IN')}T
          </div>
        </div>
      `,
    });
    marker.addListener('click', () => iw.open(state.map, marker));
    state.markers.push(marker);
  });
}

/* ─────────────────────────────────────────────────────────
   FEATURE 2 — DEMAND FORECAST TAB
───────────────────────────────────────────────────────── */
function initForecastTab() {
  const sel = document.getElementById('forecast-district-select');
  state.districts.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = `${d.name} — ${d.state}`;
    sel.appendChild(opt);
  });

  sel.addEventListener('change', () => {
    const d = state.districts.find((x) => x.id === sel.value);
    if (d) renderForecastPreview(d);
  });

  document.getElementById('btn-run-forecast').addEventListener('click', () => {
    const d = state.districts.find((x) => x.id === sel.value);
    if (d) runForecast(d);
  });
}

function renderForecastPreview(d) {
  const status = getStatus(d);
  const days = getDays(d);
  document.getElementById('forecast-preview').innerHTML = `
    <div class="card">
      <div class="flex-between" style="margin-bottom:10px">
        <div>
          <div style="font-size:16px;font-weight:700">${d.name}, ${d.state}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">Pop: ${d.population.toLocaleString('en-IN')} | Beneficiaries: ${d.beneficiaries.toLocaleString('en-IN')}</div>
        </div>
        <span class="status-badge ${status}">${status === 'red' ? '🔴 Critical' : status === 'yellow' ? '🟡 Warning' : '🟢 Adequate'}</span>
      </div>
      <div class="form-row" style="gap:8px">
        ${infoChip('📦 Current Stock', `${d.stockTonnes.toLocaleString('en-IN')} T`)}
        ${infoChip('📉 Last Month', `${d.lastMonthConsumption.toLocaleString('en-IN')} T`)}
        ${infoChip('⏱ Days Left', `${days} days`, status)}
        ${infoChip('🌧 Rainfall', d.rainfall)}
        ${infoChip('🚶 Migration', d.migrationStatus.split(' ').slice(0, 2).join(' '))}
        ${infoChip('🏪 Shops', `${d.shopCount}`)}
      </div>
    </div>
  `;
}

function infoChip(label, value, status = '') {
  const color = status === 'red' ? 'var(--red)' : status === 'yellow' ? 'var(--yellow)' : status === 'green' ? 'var(--green)' : 'var(--text-primary)';
  return `
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:8px;padding:8px 10px">
      <div style="font-size:10px;color:var(--text-muted);margin-bottom:3px">${label}</div>
      <div style="font-size:13px;font-weight:600;color:${color}">${value}</div>
    </div>
  `;
}

async function runForecast(d) {
  const resultArea = document.getElementById('forecast-result');
  resultArea.innerHTML = loadingHTML('Analyzing district data and predicting demand');

  try {
    const text = await window.Gemini.predictDemand(d);
    resultArea.innerHTML = `
      <div class="ai-result-card">
        <div class="result-header">
          <span style="font-size:20px">🤖</span>
          <div>
            <h3>AI Demand Forecast — ${d.name}</h3>
            <div style="font-size:11px;color:var(--text-muted);margin-top:2px">Generated by National PDS Intelligence AI</div>
          </div>
        </div>
        <div class="result-body">
          <div class="ai-text">${formatAIText(text)}</div>
        </div>
      </div>
    `;
  } catch (err) {
    resultArea.innerHTML = errorHTML(err.message);
  }
}

/* ─────────────────────────────────────────────────────────
   FEATURE 3 — FRAUD DETECTOR TAB
───────────────────────────────────────────────────────── */
const FRAUD_EXAMPLES = [
  { shopId: 'RS-2341', location: 'Civil Lines, Jaipur, Rajasthan', beneficiaries: 450, avgFamilySize: 4, entitlement: 5, actualKg: 18000, lastAudit: 'Jan 2024' },
  { shopId: 'BR-0987', location: 'Muzaffarpur, Bihar', beneficiaries: 320, avgFamilySize: 5, entitlement: 5, actualKg: 9800, lastAudit: 'Never' },
  { shopId: 'OD-1122', location: 'Kalahandi, Odisha', beneficiaries: 280, avgFamilySize: 4, entitlement: 5, actualKg: 4200, lastAudit: 'Feb 2024' },
];

function initFraudTab() {
  renderFraudExamples();

  document.getElementById('btn-run-fraud').addEventListener('click', runFraudCheck);
  document.getElementById('fraud-beneficiaries').addEventListener('input', updateExpected);
  document.getElementById('fraud-family-size').addEventListener('input', updateExpected);
  document.getElementById('fraud-entitlement').addEventListener('input', updateExpected);
}

function updateExpected() {
  const b = parseInt(document.getElementById('fraud-beneficiaries').value) || 0;
  const f = parseFloat(document.getElementById('fraud-family-size').value) || 0;
  const e = parseFloat(document.getElementById('fraud-entitlement').value) || 0;
  const expected = b * f * e;
  document.getElementById('fraud-expected').value = expected > 0 ? expected.toFixed(0) : '';
}

function renderFraudExamples() {
  const container = document.getElementById('fraud-examples-list');
  container.innerHTML = FRAUD_EXAMPLES.map((ex) => {
    const expected = ex.beneficiaries * ex.avgFamilySize * ex.entitlement;
    const excess = ((ex.actualKg - expected) / expected * 100).toFixed(0);
    return `
      <div class="fraud-example-item" onclick="loadFraudExample(${FRAUD_EXAMPLES.indexOf(ex)})">
        <div class="fraud-example-left">
          <div class="fraud-example-id">Shop ${ex.shopId}</div>
          <div class="fraud-example-loc">${ex.location}</div>
        </div>
        <span class="fraud-excess">+${excess}%</span>
      </div>
    `;
  }).join('');
}

window.loadFraudExample = function (idx) {
  const ex = FRAUD_EXAMPLES[idx];
  document.getElementById('fraud-shop-id').value = ex.shopId;
  document.getElementById('fraud-location').value = ex.location;
  document.getElementById('fraud-beneficiaries').value = ex.beneficiaries;
  document.getElementById('fraud-family-size').value = ex.avgFamilySize;
  document.getElementById('fraud-entitlement').value = ex.entitlement;
  document.getElementById('fraud-actual-kg').value = ex.actualKg;
  document.getElementById('fraud-last-audit').value = ex.lastAudit;
  updateExpected();
};

async function runFraudCheck() {
  const shopData = {
    shopId: document.getElementById('fraud-shop-id').value || 'Unknown',
    location: document.getElementById('fraud-location').value || 'Unknown',
    beneficiaries: parseInt(document.getElementById('fraud-beneficiaries').value) || 0,
    avgFamilySize: parseFloat(document.getElementById('fraud-family-size').value) || 4,
    entitlement: parseFloat(document.getElementById('fraud-entitlement').value) || 5,
    actualKg: parseFloat(document.getElementById('fraud-actual-kg').value) || 0,
    lastAudit: document.getElementById('fraud-last-audit').value || 'Unknown',
  };

  if (!shopData.beneficiaries || !shopData.actualKg) {
    document.getElementById('fraud-result').innerHTML = errorHTML('Please fill in all required fields (beneficiaries and actual kg distributed).');
    return;
  }

  document.getElementById('fraud-result').innerHTML = loadingHTML('Analyzing distribution patterns for anomalies');

  try {
    const text = await window.Gemini.detectFraud(shopData);
    const expected = shopData.beneficiaries * shopData.avgFamilySize * shopData.entitlement;
    const diff = shopData.actualKg - expected;
    const isSuspicious = diff > 0 && diff / expected > 0.2;

    document.getElementById('fraud-result').innerHTML = `
      <div class="ai-result-card" style="border-color:${isSuspicious ? 'var(--red)' : 'var(--border)'}">
        <div class="result-header" style="background:${isSuspicious ? 'var(--red-bg)' : 'var(--green-bg)'}">
          <span style="font-size:22px">${isSuspicious ? '🚨' : '✅'}</span>
          <div>
            <h3>${isSuspicious ? 'Fraud Risk Detected' : 'No Anomaly Detected'} — Shop ${shopData.shopId}</h3>
            <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${shopData.location}</div>
          </div>
        </div>
        <div class="result-body">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:16px">
            ${infoChip('Expected', expected.toFixed(0) + ' kg')}
            ${infoChip('Actual', shopData.actualKg + ' kg')}
            ${infoChip('Difference', (diff >= 0 ? '+' : '') + diff.toFixed(0) + ' kg', diff > expected * 0.2 ? 'red' : diff < -expected * 0.2 ? 'yellow' : 'green')}
          </div>
          <div class="ai-text">${formatAIText(text)}</div>
        </div>
      </div>
    `;
  } catch (err) {
    document.getElementById('fraud-result').innerHTML = errorHTML(err.message);
  }
}

/* ─────────────────────────────────────────────────────────
   FEATURE 4 — CHATBOT TAB
───────────────────────────────────────────────────────── */
const QUICK_QUESTIONS = [
  'Which districts face shortage in June?',
  'Why is Barmer always at risk?',
  'Compare Rajasthan vs Bihar status',
  'How to reduce PDS fraud?',
  'Which state needs most attention?',
];

function initChatTab() {
  renderQuickSuggestions();
  addWelcomeMessage();

  document.getElementById('btn-send-chat').addEventListener('click', sendChatMessage);
  document.getElementById('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage();
    }
  });
}

function renderQuickSuggestions() {
  const container = document.getElementById('quick-suggestions');
  container.innerHTML = QUICK_QUESTIONS.map((q) => `
    <button class="suggestion-chip" onclick="useSuggestion(this, '${q}')">${q}</button>
  `).join('');
}

window.useSuggestion = function (el, text) {
  document.getElementById('chat-input').value = text;
  sendChatMessage();
};

function addWelcomeMessage() {
  const criticalCount = state.districts.filter(d => getStatus(d) === 'red').length;
  const districtCount = state.districts.length || 60;
  
  appendChatMessage('ai', `Hello! I'm **RationAI**, your intelligent assistant for India's Public Distribution System. 🌾

I am currently connected to the live National UI tracking data on **${districtCount} major districts** across India.

Right now, **${criticalCount > 0 ? criticalCount : 'several'} districts are in critical shortage** (< 3 weeks of stock). I can help you:
• Analyze shortage risks and causes
• Provide insights on ANY district in India (even ones not mapped!)
• Compare district performance
• Recommend allocation strategies
• Explain fraud patterns

What would you like to know?`);
}

function appendChatMessage(role, content) {
  const container = document.getElementById('chat-messages');
  const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;

  if (role === 'ai') {
    div.innerHTML = `
      <div class="msg-avatar ai">🤖</div>
      <div>
        <div class="msg-bubble">${content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/•/g, '•')}</div>
        <div class="msg-time">${time}</div>
      </div>
    `;
  } else {
    div.innerHTML = `
      <div class="msg-avatar user-av">👤</div>
      <div>
        <div class="msg-bubble">${escapeHtml(content)}</div>
        <div class="msg-time" style="text-align:right">${time}</div>
      </div>
    `;
  }

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function showTypingIndicator() {
  const container = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.id = 'typing-indicator';
  div.className = 'typing-indicator';
  div.innerHTML = `
    <div class="msg-avatar ai">🤖</div>
    <div class="typing-dots"><span></span><span></span><span></span></div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function removeTypingIndicator() {
  document.getElementById('typing-indicator')?.remove();
}

async function sendChatMessage() {
  const input = document.getElementById('chat-input');
  const msg = input.value.trim();
  if (!msg || state.isChatLoading) return;

  input.value = '';
  state.isChatLoading = true;
  document.getElementById('btn-send-chat').disabled = true;

  appendChatMessage('user', msg);
  state.chatHistory.push({ role: 'user', content: msg });

  showTypingIndicator();

  try {
    const reply = await window.Gemini.chatWithAI(msg, state.chatHistory, state.districts);
    removeTypingIndicator();
    appendChatMessage('ai', reply);
    state.chatHistory.push({ role: 'ai', content: reply });
  } catch (err) {
    removeTypingIndicator();
    appendChatMessage('ai', `⚠️ Error: ${err.message}`);
  }

  state.isChatLoading = false;
  document.getElementById('btn-send-chat').disabled = false;
  input.focus();
}

/* ─────────────────────────────────────────────────────────
   FEATURE 7 — REPORTS TAB
───────────────────────────────────────────────────────── */
function initReportsTab() {
  const states = [...new Set(state.districts.map((d) => d.state))].sort();
  const sel = document.getElementById('report-state-select');
  states.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    sel.appendChild(opt);
  });

  document.getElementById('btn-generate-report').addEventListener('click', generateReport);
}

async function generateReport() {
  const stateName = document.getElementById('report-state-select').value;
  if (!stateName) {
    alert('Please select a state.');
    return;
  }

  const btn = document.getElementById('btn-generate-report');
  btn.disabled = true;
  btn.textContent = '⏳ Generating...';

  document.getElementById('report-output-area').innerHTML = loadingHTML('Generating official PDS report for ' + stateName);

  try {
    const reportText = await window.Gemini.generateReport(stateName, state.districts);
    const stateDistricts = state.districts.filter((d) => d.state === stateName);
    const critical = stateDistricts.filter((d) => getStatus(d) === 'red').length;
    const date = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

    document.getElementById('report-output-area').innerHTML = `
      <div class="report-output">
        <div class="report-toolbar">
          <div class="report-title-bar">
            📄 <span>PDS Monthly Report — ${stateName}</span>
            <span class="badge ${critical > 0 ? 'red' : 'green'}">${critical > 0 ? `${critical} Critical` : 'Stable'}</span>
          </div>
          <div style="display:flex;gap:8px">
            <span style="font-size:11px;color:var(--text-muted)">Generated: ${date}</span>
            <button class="btn btn-secondary" style="padding:4px 10px;font-size:11px" onclick="copyReport()">📋 Copy</button>
          </div>
        </div>
        <div class="report-content" id="report-text">${formatAIText(reportText)}</div>
      </div>
    `;
  } catch (err) {
    document.getElementById('report-output-area').innerHTML = errorHTML(err.message);
  }

  btn.disabled = false;
  btn.textContent = '📄 Generate Report';
}

window.copyReport = function () {
  const text = document.getElementById('report-text')?.innerText || '';
  navigator.clipboard.writeText(text).then(() => {
    const btn = event.target;
    btn.textContent = '✅ Copied!';
    setTimeout(() => (btn.textContent = '📋 Copy'), 2000);
  });
};

/* ─────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────── */
function loadingHTML(msg = 'AI is processing') {
  return `
    <div class="ai-loading">
      <div class="spinner"></div>
      <div class="loading-text">${msg}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:-8px">Establishing secure connection...</div>
    </div>
  `;
}

function errorHTML(msg) {
  return `
    <div class="error-card">
      <span style="font-size:20px;flex-shrink:0">⚠️</span>
      <div>
        <strong style="display:block;margin-bottom:4px">Error</strong>
        ${escapeHtml(msg)}
      </div>
    </div>
  `;
}

function formatAIText(text) {
  return escapeHtml(text)
    .replace(/\b(CRITICAL|URGENT|YES)\b/g, '<span class="highlight-critical">$1</span>')
    .replace(/\b(HIGH|WARNING|SUSPICIOUS)\b/g, '<span class="highlight-warning">$1</span>')
    .replace(/\b(ADEQUATE|SURPLUS|ROUTINE|NO)\b/g, '<span class="highlight-good">$1</span>')
    .replace(/\b(PREDICTED DEMAND|STOCK STATUS|CONFIDENCE|SEVERITY|FRAUD TYPE|RECOMMENDED ACTION|RECOMMENDATION|PRIORITY)\b:/g, '<strong style="color:var(--text-primary)">$1:</strong>');
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ─────────────────────────────────────────────────────────
   GOOGLE MAPS DARK THEME
───────────────────────────────────────────────────────── */
const DARK_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#0a0e1a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0a0e1a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6b7280' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#1c3042' }] },
  { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#2d3f5a' }, { weight: 1 }] },
  { featureType: 'administrative.province', elementType: 'geometry.stroke', stylers: [{ color: '#1e3048' }, { weight: 0.5 }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1a2744' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#1a3355' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#050c18' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#374151' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#0d1424' }] },
];
