// Demo data for Network Monitor dashboard
const STORAGE_KEY = 'network-monitor-devices';
const MAPS_KEY = 'network-monitor-maps';
const ACTIVE_MAP_KEY = 'network-monitor-active-map';

const defaultDevices = [];

let devices = loadDevices();
let maps = loadMaps();
let activeMapId = loadActiveMapId();

function makeId() {
  return 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function loadDevices() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...defaultDevices];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map(d => ({ id: d.id || makeId(), ...d }));
    }
    return [...defaultDevices];
  } catch {
    return [...defaultDevices];
  }
}

function saveDevices() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
}

function defaultMaps() {
  return [{
    id: makeId(),
    name: 'My Network Map',
    devices: devices.map(d => ({ deviceId: d.id, port: d.port || '' }))
  }];
}

function loadMaps() {
  try {
    const raw = localStorage.getItem(MAPS_KEY);
    if (!raw) {
      const m = defaultMaps();
      localStorage.setItem(MAPS_KEY, JSON.stringify(m));
      return m;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(m => ({
        id: m.id || makeId(),
        name: m.name || 'Map',
        devices: Array.isArray(m.devices) ? m.devices : []
      }));
    }
  } catch {}
  const m = defaultMaps();
  localStorage.setItem(MAPS_KEY, JSON.stringify(m));
  return m;
}

function saveMaps() {
  localStorage.setItem(MAPS_KEY, JSON.stringify(maps));
}

function loadActiveMapId() {
  const id = localStorage.getItem(ACTIVE_MAP_KEY);
  if (id && maps.some(m => m.id === id)) return id;
  return maps[0]?.id || null;
}

function setActiveMap(id) {
  activeMapId = id;
  localStorage.setItem(ACTIVE_MAP_KEY, id);
}

function getActiveMap() {
  return maps.find(m => m.id === activeMapId) || maps[0] || null;
}

function getMapDevices() {
  const map = getActiveMap();
  if (!map) return [];
  return map.devices.map(entry => {
    const device = devices.find(d => d.id === entry.deviceId);
    if (!device) return null;
    return { ...device, port: entry.port || device.port || '' };
  }).filter(Boolean);
}

function renderMapControls() {
  const mapSelect = document.getElementById('mapSelect');
  const deviceSelect = document.getElementById('mapDeviceSelect');
  const list = document.getElementById('mapDeviceList');
  if (!mapSelect || !deviceSelect || !list) return;

  const active = getActiveMap();
  mapSelect.innerHTML = maps.map(m => `<option value="${escapeHtml(m.id)}" ${m.id === active?.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('');

  const inMapIds = new Set((active?.devices || []).map(d => d.deviceId));
  const available = devices.filter(d => !inMapIds.has(d.id));
  deviceSelect.innerHTML = available.length
    ? available.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.ip)})</option>`).join('')
    : `<option value="">No more devices</option>`;

  if (!active || active.devices.length === 0) {
    list.innerHTML = '<span class="muted">No devices in this map yet.</span>';
    return;
  }

  list.innerHTML = active.devices.map(entry => {
    const d = devices.find(x => x.id === entry.deviceId);
    if (!d) return '';
    const label = `${d.name}${entry.port ? ' [' + entry.port + ']' : ''}`;
    return `<span class="map-device-chip">${escapeHtml(label)} <button type="button" data-remove-map-device="${escapeHtml(entry.deviceId)}" aria-label="Remove">✕</button></span>`;
  }).join('');
}

const alerts = [];

const state = {
  page: 'dashboard',
  query: '',
  statusFilter: 'all'
};

let trafficChart = null;
let availabilityChart = null;

function normalize(text) {
  return String(text).toLowerCase();
}

function getFilteredDevices() {
  return devices.filter((d) => {
    const matchesQuery = !state.query || [d.name, d.ip, d.type, d.location, d.status].some(v => normalize(v).includes(state.query));
    const matchesStatus = state.statusFilter === 'all' || d.status === state.statusFilter;
    return matchesQuery && matchesStatus;
  });
}

function renderStats() {
  const total = devices.length;
  const up = devices.filter(d => d.status === 'up').length;
  const down = devices.filter(d => d.status === 'down').length;
  const alertCount = devices.filter(d => d.status === 'warning' || d.status === 'down').length;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-up').textContent = up;
  document.getElementById('stat-down').textContent = down;
  document.getElementById('stat-alerts').textContent = alertCount;
}

function statusBadge(status) {
  const labels = { up: 'Up', down: 'Down', warning: 'Warning' };
  const cls = { up: 'badge-up', down: 'badge-down', warning: 'badge-warning' };
  return `<span class="badge ${cls[status] || 'badge-warning'}">${labels[status] || status}</span>`;
}

function renderDevices() {
  const tbody = document.getElementById('deviceTableBody');
  const rows = getFilteredDevices();

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted" style="padding:28px 16px; text-align:center;">No devices match your filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((d) => `
    <tr>
      <td>${statusBadge(d.status)}</td>
      <td>
        <span class="device-name">${escapeHtml(d.name)}</span>
        <span class="device-sub">${escapeHtml(d.location || '-')}</span>
      </td>
      <td class="muted">${escapeHtml(d.ip)}</td>
      <td>${escapeHtml(d.type)}</td>
      <td>${escapeHtml(d.uptime || '-')}</td>
      <td class="muted">${escapeHtml(d.lastCheck || 'Not checked yet')}</td>
      <td>
        <div class="table-actions">
          <button class="action-btn" data-action="edit" data-id="${escapeHtml(d.id)}">Edit</button>
          <button class="action-btn danger" data-action="delete" data-id="${escapeHtml(d.id)}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderAlerts() {
  const list = document.getElementById('alertList');
  const icons = { down: '✕', warning: '!', up: '✓' };
  list.innerHTML = alerts.map((a) => `
    <li class="alert-item">
      <div class="alert-icon ${a.severity}">${icons[a.severity] || '!'}</div>
      <div>
        <p class="alert-title">${escapeHtml(a.title)}</p>
        <p class="alert-text">${escapeHtml(a.text)}</p>
        <div class="alert-time">${escapeHtml(a.time)}</div>
      </div>
    </li>
  `).join('');
}

const MAP_POS_KEY = 'network-monitor-map-positions';
let selectedMapId = null;
let liveTrafficEnabled = true;
let trafficTimer = null;
const trafficById = {};

function loadMapPositions() {
  try { return JSON.parse(localStorage.getItem(MAP_POS_KEY) || '{}'); } catch { return {}; }
}
function saveMapPositions(pos) {
  localStorage.setItem(MAP_POS_KEY, JSON.stringify(pos));
}
function getDeviceIcon(type) {
  const t = (type || '').toLowerCase();
  const common = 'width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  if (t.includes('router')) return `<svg ${common}><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>`;
  if (t.includes('switch')) return `<svg ${common}><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M8 11h2l-1-1m1 1-1 1M16 11h-2l1-1m-1 1 1 1"/></svg>`;
  if (t.includes('firewall')) return `<svg ${common}><path d="M12 3 20 6v5c0 5-3.5 7.5-8 10-4.5-2.5-8-5-8-10V6l8-3Z"/><path d="M8 11h8M12 7v8"/></svg>`;
  if (t.includes('server')) return `<svg ${common}><rect x="4" y="3" width="16" height="6" rx="2"/><rect x="4" y="15" width="16" height="6" rx="2"/><path d="M8 6h.01M8 18h.01"/></svg>`;
  if (t.includes('access')) return `<svg ${common}><path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><path d="M12 20h.01"/></svg>`;
  if (t.includes('storage')) return `<svg ${common}><ellipse cx="12" cy="5" rx="7" ry="2.5"/><path d="M5 5v7c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V5"/><path d="M5 12v7c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-7"/></svg>`;
  if (t.includes('printer')) return `<svg ${common}><path d="M7 8V3h10v5M7 17h10v4H7z"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M8 12h.01"/></svg>`;
  return `<svg ${common}><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/></svg>`;
}
function defaultMapPosition(index, total, width, height) {
  const cx = width / 2;
  const cy = height / 2;
  if (index === 0) return { x: cx - 55, y: cy - 20 };
  const n = Math.max(total - 1, 1);
  const angle = ((index - 1) / n) * Math.PI * 2 - Math.PI / 2;
  const rx = Math.min(width * 0.34, 280);
  const ry = Math.min(height * 0.30, 170);
  return { x: cx + Math.cos(angle) * rx - 55, y: cy + Math.sin(angle) * ry - 40 };
}

function renderMap() {
  const map = document.getElementById('dudeMap');
  const nodesLayer = document.getElementById('dudeMapNodes');
  const linksLayer = document.getElementById('dudeMapLinks');
  if (!map || !nodesLayer || !linksLayer) return;

  const width = map.clientWidth || 900;
  const height = map.clientHeight || 560;
  const positions = loadMapPositions();
  const mapDevices = getMapDevices();

  renderMapControls();

  // virtual cloud node
  const cloudPos = positions['__cloud__'] || { x: Math.max(40, width / 2 - 55), y: 30 };
  const cloudHtml = `
    <div class="dude-node up ${selectedMapId === '__cloud__' ? 'selected' : ''}" data-id="__cloud__" data-virtual="1" style="left:${cloudPos.x}px; top:${cloudPos.y}px;">
      <div class="dude-node-icon" style="border-radius:50%;">☁</div>
      <div class="dude-node-name">Internet</div>
      <div class="dude-node-ip">Cloud</div>
    </div>`;

  if (mapDevices.length === 0) {
    nodesLayer.innerHTML = cloudHtml + `<div class="muted" style="position:absolute;left:20px;bottom:20px;">No devices in this map. Add devices using the panel above.</div>`;
    linksLayer.innerHTML = '';
    bindMapDrag();
    renderMapDetails(null);
    return;
  }

  const deviceHtml = mapDevices.map((d, i) => {
    const pos = positions[d.id] || defaultMapPosition(i, mapDevices.length, width, height);
    const status = d.status || 'warning';
    const selected = selectedMapId === d.id ? 'selected' : '';
    return `
      <div class="dude-node ${escapeHtml(status)} ${selected}" data-id="${escapeHtml(d.id)}" style="left:${pos.x}px; top:${pos.y}px;">
        <div class="dude-node-icon">${getDeviceIcon(d.type)}</div>
        <div class="dude-node-name">${escapeHtml(d.name)}</div>
        <div class="dude-node-ip">${escapeHtml(d.ip || '-')}${d.port ? ' | ' + escapeHtml(d.port) : ''}</div>
      </div>
    `;
  }).join('');

  nodesLayer.innerHTML = cloudHtml + deviceHtml;
  drawMapLinks();
  bindMapDrag();
  const selected = devices.find(d => d.id === selectedMapId);
  const active = getActiveMap();
  const mapEntry = active?.devices.find(x => x.deviceId === selectedMapId);
  renderMapDetails(selected ? { ...selected, port: mapEntry?.port || selected.port || '' } : null);
}

function getTrafficForDevice(device) {
  if (!liveTrafficEnabled) return null;
  if (device.status === 'down') return { inMbps: 0, outMbps: 0 };
  const prev = trafficById[device.id] || { inMbps: 20 + Math.random() * 80, outMbps: 10 + Math.random() * 50 };
  const drift = () => (Math.random() - 0.5) * 18;
  const inMbps = Math.max(1, Math.round((prev.inMbps + drift()) * 10) / 10);
  const outMbps = Math.max(1, Math.round((prev.outMbps + drift() * 0.7) * 10) / 10);
  trafficById[device.id] = { inMbps, outMbps };
  return trafficById[device.id];
}

function drawMapLinks() {
  const map = document.getElementById('dudeMap');
  const linksLayer = document.getElementById('dudeMapLinks');
  if (!map || !linksLayer) return;
  const width = map.clientWidth || 900;
  const height = map.clientHeight || 560;
  linksLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);

  const nodeEls = Array.from(map.querySelectorAll('.dude-node'));
  if (nodeEls.length < 2) { linksLayer.innerHTML = ''; return; }

  const getCenter = (el) => {
    const r = el.getBoundingClientRect();
    const m = map.getBoundingClientRect();
    return { x: (r.left - m.left) + r.width / 2, y: (r.top - m.top) + 30, el };
  };

  const cloud = nodeEls.find(el => el.dataset.id === '__cloud__');
  const deviceEls = nodeEls.filter(el => el.dataset.id !== '__cloud__');
  if (!cloud || deviceEls.length === 0) { linksLayer.innerHTML = ''; return; }

  const c = getCenter(cloud);
  // pick gateway: first router/firewall, else first device
  const gatewayEl = deviceEls.find(el => {
    const d = devices.find(x => x.id === el.dataset.id);
    const t = (d?.type || '').toLowerCase();
    return t.includes('router') || t.includes('firewall');
  }) || deviceEls[0];
  const g = getCenter(gatewayEl);
  const gatewayDevice = devices.find(x => x.id === gatewayEl.dataset.id);

  const lines = [];
  // Cloud to gateway link
  const gwTraffic = gatewayDevice ? getTrafficForDevice(gatewayDevice) : null;
  const gwLabel = gwTraffic ? `↓ ${gwTraffic.inMbps} Mbps ↑ ${gwTraffic.outMbps} Mbps` : '';
  lines.push(`<line x1="${c.x}" y1="${c.y}" x2="${g.x}" y2="${g.y}" stroke="#6fa4df" stroke-width="3" />`);
  if (liveTrafficEnabled) {
    lines.push(`<line x1="${c.x}" y1="${c.y}" x2="${g.x}" y2="${g.y}" stroke="#ffffff" stroke-width="2" stroke-dasharray="8 10" class="traffic-flow" opacity="0.9" />`);
  }
  if (gwLabel) {
    lines.push(`<text x="${(c.x + g.x) / 2}" y="${(c.y + g.y) / 2 - 6}" class="map-link-label" text-anchor="middle">${escapeHtml(gwLabel)}</text>`);
  }

  deviceEls.forEach((el) => {
    if (el === gatewayEl) return;
    const p = getCenter(el);
    const d = devices.find(x => x.id === el.dataset.id);
    const down = el.classList.contains('down');
    const warn = el.classList.contains('warning');
    const color = down ? '#e06b6b' : warn ? '#e6bf44' : '#67b48d';
    const traffic = d ? getTrafficForDevice(d) : null;
    const widthLine = traffic ? Math.min(5, 2 + (traffic.inMbps + traffic.outMbps) / 120) : 2;
    lines.push(`<line x1="${g.x}" y1="${g.y}" x2="${p.x}" y2="${p.y}" stroke="${color}" stroke-width="${widthLine}" stroke-dasharray="${down ? '6 4' : '0'}" />`);
    if (liveTrafficEnabled && !down) {
      lines.push(`<line x1="${g.x}" y1="${g.y}" x2="${p.x}" y2="${p.y}" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="6 10" class="traffic-flow" opacity="0.85" />`);
    }
    const latency = d?.latencyMs != null ? `${d.latencyMs}ms` : (down ? 'timeout' : '');
    const trafficLabel = traffic ? `↓${traffic.inMbps} ↑${traffic.outMbps} Mbps` : '';
    const label = [latency, trafficLabel].filter(Boolean).join(' | ');
    if (label) {
      const mx = (g.x + p.x) / 2;
      const my = (g.y + p.y) / 2 - 6;
      lines.push(`<text x="${mx}" y="${my}" class="map-link-label" text-anchor="middle">${escapeHtml(label)}</text>`);
    }
  });

  linksLayer.innerHTML = lines.join('');
}

function renderMapDetails(device) {
  const body = document.getElementById('mapDetailsBody');
  if (!body) return;
  if (!device) {
    body.innerHTML = '<span class="muted">Click a device on the map to see details.</span>';
    return;
  }
  body.innerHTML = `
    <div class="map-detail-row"><span class="map-detail-key">Name</span><span class="map-detail-val">${escapeHtml(device.name)}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">IP</span><span class="map-detail-val">${escapeHtml(device.ip || '-')}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">Type</span><span class="map-detail-val">${escapeHtml(device.type || '-')}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">Location</span><span class="map-detail-val">${escapeHtml(device.location || '-')}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">Status</span><span class="map-detail-val">${escapeHtml((device.status || '-').toUpperCase())}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">Latency</span><span class="map-detail-val">${device.latencyMs != null ? escapeHtml(device.latencyMs + ' ms') : '-'}</span></div>
    <div class="map-detail-row"><span class="map-detail-key">Last Check</span><span class="map-detail-val">${escapeHtml(device.lastCheck || 'Not checked yet')}</span></div>
    <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap;">
      <button class="btn btn-secondary btn-small" id="mapEditBtn">Edit</button>
      <button class="btn btn-primary btn-small" id="mapPingBtn">Check status</button>
    </div>
  `;
  const editBtn = document.getElementById('mapEditBtn');
  if (editBtn) editBtn.addEventListener('click', () => openDeviceModal(device));
  const pingBtn = document.getElementById('mapPingBtn');
  if (pingBtn) pingBtn.addEventListener('click', () => checkDeviceStatus(device.id));
}

async function checkDeviceStatus(id) {
  const device = devices.find(d => d.id === id);
  if (!device) return;

  // Browser demo limitation: real ICMP ping is not available. We do a best-effort web check.
  const host = (device.ip || '').trim();
  const isHttp = /^https?:\/\//i.test(host);
  const looksWeb = isHttp || /\.(com|net|org|io|local|lan)$/i.test(host);
  const start = performance.now();

  if (looksWeb) {
    const url = isHttp ? host : `https://${host}`;
    try {
      await fetch(url, { mode: 'no-cors', cache: 'no-store' });
      const ms = Math.max(1, Math.round(performance.now() - start));
      device.status = 'up';
      device.latencyMs = ms;
      device.lastCheck = new Date().toLocaleString();
    } catch {
      device.status = 'down';
      device.latencyMs = null;
      device.lastCheck = new Date().toLocaleString();
    }
  } else {
    // Demo fallback: simulate a quick check result so UI is interactive.
    const simulatedMs = Math.floor(2 + Math.random() * 30);
    const failChance = device.status === 'down' ? 0.7 : 0.1;
    const ok = Math.random() > failChance;
    device.status = ok ? (simulatedMs > 20 ? 'warning' : 'up') : 'down';
    device.latencyMs = ok ? simulatedMs : null;
    device.lastCheck = new Date().toLocaleString() + ' (simulated)';
  }

  saveDevices();
  renderStats();
  renderDevices();
  renderCharts();
  renderMap();
}

let contextMenuDeviceId = null;

function showContextMenu(x, y, deviceId) {
  const menu = document.getElementById('contextMenu');
  if (!menu) return;
  contextMenuDeviceId = deviceId;
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.classList.remove('hidden');
}

function hideContextMenu() {
  const menu = document.getElementById('contextMenu');
  if (menu) menu.classList.add('hidden');
  contextMenuDeviceId = null;
}

function handleContextMenuAction(action) {
  const id = contextMenuDeviceId;
  hideContextMenu();
  const device = devices.find(d => d.id === id);
  if (!device) return;
  if (action === 'details') {
    selectedMapId = id;
    setPage('map');
    renderMap();
  } else if (action === 'ping') {
    checkDeviceStatus(id);
  } else if (action === 'edit') {
    openDeviceModal(device);
  } else if (action === 'delete') {
    const ok = confirm(`Delete device "${device.name}"?`);
    if (!ok) return;
    devices = devices.filter(d => d.id !== id);
    if (selectedMapId === id) selectedMapId = null;
    saveDevices();
    renderStats(); renderDevices(); renderCharts(); renderMap();
  }
}

function bindMapDrag() {
  const map = document.getElementById('dudeMap');
  if (!map) return;
  const nodes = map.querySelectorAll('.dude-node');
  nodes.forEach((node) => {
    node.onmousedown = (e) => { if (e.button === 0) startDrag(e, node); };
    node.ondblclick = () => {
      const id = node.dataset.id;
      if (id === '__cloud__') return;
      const device = devices.find(d => d.id === id);
      if (device) openDeviceModal(device);
    };
    node.onclick = (e) => {
      if (window.__mapJustDragged) return;
      const id = node.dataset.id;
      selectedMapId = id === '__cloud__' ? null : id;
      map.querySelectorAll('.dude-node').forEach(n => n.classList.toggle('selected', n.dataset.id === selectedMapId));
      renderMapDetails(devices.find(d => d.id === selectedMapId) || null);
    };
    node.oncontextmenu = (e) => {
      e.preventDefault();
      const id = node.dataset.id;
      if (id === '__cloud__') return;
      selectedMapId = id;
      map.querySelectorAll('.dude-node').forEach(n => n.classList.toggle('selected', n.dataset.id === selectedMapId));
      renderMapDetails(devices.find(d => d.id === selectedMapId) || null);
      showContextMenu(e.clientX, e.clientY, id);
    };
  });
}

function startDrag(e, node) {
  e.preventDefault();
  const map = document.getElementById('dudeMap');
  const rect = map.getBoundingClientRect();
  const startX = e.clientX;
  const startY = e.clientY;
  const origLeft = parseFloat(node.style.left) || 0;
  const origTop = parseFloat(node.style.top) || 0;
  let moved = false;

  function onMove(ev) {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
    const maxX = rect.width - 120;
    const maxY = rect.height - 100;
    const nextX = Math.min(Math.max(0, origLeft + dx), Math.max(0, maxX));
    const nextY = Math.min(Math.max(0, origTop + dy), Math.max(0, maxY));
    node.style.left = nextX + 'px';
    node.style.top = nextY + 'px';
    drawMapLinks();
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    const positions = loadMapPositions();
    positions[node.dataset.id] = {
      x: parseFloat(node.style.left) || 0,
      y: parseFloat(node.style.top) || 0
    };
    saveMapPositions(positions);
    if (moved) {
      window.__mapJustDragged = true;
      setTimeout(() => { window.__mapJustDragged = false; }, 0);
    }
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

function resetMapLayout() {
  localStorage.removeItem(MAP_POS_KEY);
  renderMap();
}

function startTrafficUpdates() {
  if (trafficTimer) clearInterval(trafficTimer);
  trafficTimer = setInterval(() => {
    if (!liveTrafficEnabled) return;
    // update traffic values and redraw links
    devices.forEach(d => getTrafficForDevice(d));
    if (state.page === 'map') drawMapLinks();
  }, 2000);
}

function stopTrafficUpdates() {
  if (trafficTimer) {
    clearInterval(trafficTimer);
    trafficTimer = null;
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function setPage(page) {
  state.page = page;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  const title = document.getElementById('page-title');
  const subtitle = document.getElementById('page-subtitle');
  const stats = document.getElementById('statsGrid');
  const content = document.querySelector('.content-grid');
  const charts = document.getElementById('chartsSection');
  const mapPanel = document.getElementById('mapPanel');
  const settings = document.getElementById('settingsPanel');

  // Default: show dashboard sections
  stats.classList.remove('hidden');
  content.classList.remove('hidden');
  charts.classList.remove('hidden');
  mapPanel.classList.add('hidden');
  settings.classList.add('hidden');

  if (page === 'dashboard') {
    title.textContent = 'Dashboard';
    subtitle.textContent = 'Overview of your network health and device status.';
  } else if (page === 'devices') {
    title.textContent = 'Devices';
    subtitle.textContent = 'All monitored devices in your network.';
    charts.classList.add('hidden');
  } else if (page === 'map') {
    title.textContent = 'Network Map';
    subtitle.textContent = 'Dude-style visual map of your monitored devices.';
    stats.classList.add('hidden');
    content.classList.add('hidden');
    charts.classList.add('hidden');
    mapPanel.classList.remove('hidden');
    renderMap();
  } else if (page === 'alerts') {
    title.textContent = 'Alerts';
    subtitle.textContent = 'Active and recent alerts from monitored devices.';
    charts.classList.add('hidden');
  } else if (page === 'settings') {
    title.textContent = 'Settings';
    subtitle.textContent = 'Configure your network monitoring preferences.';
    stats.classList.add('hidden');
    content.classList.add('hidden');
    charts.classList.add('hidden');
    settings.classList.remove('hidden');
  }
}

function updateLastUpdated() {
  const el = document.getElementById('lastUpdated');
  const now = new Date();
  el.textContent = 'Last updated: ' + now.toLocaleString();
}

function renderCharts() {
  const trafficCtx = document.getElementById('trafficChart');
  const availabilityCtx = document.getElementById('availabilityChart');
  if (!trafficCtx || !availabilityCtx || typeof Chart === 'undefined') return;

  const labels = ['10:00', '10:10', '10:20', '10:30', '10:40', '10:50', '11:00'];
  const inData = [120, 190, 170, 220, 260, 240, 280];
  const outData = [80, 120, 110, 160, 180, 170, 210];

  if (trafficChart) trafficChart.destroy();
  trafficChart = new Chart(trafficCtx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Inbound (Mbps)', data: inData, borderColor: '#2f7df6', backgroundColor: 'rgba(47,125,246,0.12)', tension: 0.35, fill: true },
        { label: 'Outbound (Mbps)', data: outData, borderColor: '#1f9d63', backgroundColor: 'rgba(31,157,99,0.10)', tension: 0.35, fill: true }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });

  const up = devices.filter(d => d.status === 'up').length;
  const down = devices.filter(d => d.status === 'down').length;
  const warning = devices.filter(d => d.status === 'warning').length;

  if (availabilityChart) availabilityChart.destroy();
  availabilityChart = new Chart(availabilityCtx, {
    type: 'doughnut',
    data: {
      labels: ['Up', 'Down', 'Warning'],
      datasets: [{
        data: [up, down, warning],
        backgroundColor: ['#1f9d63', '#dc4a4a', '#d89b1e'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      cutout: '68%'
    }
  });
}

function refreshData() {
  // Demo refresh: just re-render and update timestamp.
  // Later this can fetch real data from an API.
  renderStats();
  renderDevices();
  renderAlerts();
  renderCharts();
  renderMap();
  updateLastUpdated();

  const btn = document.getElementById('refreshBtn');
  const original = btn.textContent;
  btn.textContent = 'Refreshed';
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = original;
    btn.disabled = false;
  }, 800);
}

function openDeviceModal(device = null) {
  const modal = document.getElementById('deviceModal');
  const title = document.getElementById('modalTitle');
  document.getElementById('deviceId').value = device?.id || '';
  document.getElementById('deviceName').value = device?.name || '';
  document.getElementById('deviceIp').value = device?.ip || '';
  document.getElementById('devicePort').value = device?.port || '';
  document.getElementById('deviceType').value = device?.type || 'Router';
  document.getElementById('deviceLocation').value = device?.location || '';
  document.getElementById('deviceStatus').value = device?.status || 'up';
  title.textContent = device ? 'Edit Device' : 'Add Device';
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}

function closeDeviceModal() {
  const modal = document.getElementById('deviceModal');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  document.getElementById('deviceForm').reset();
  document.getElementById('deviceId').value = '';
}

function upsertDeviceFromForm(event) {
  event.preventDefault();
  const id = document.getElementById('deviceId').value.trim();
  const existing = devices.find(d => d.id === id);
  const payload = {
    name: document.getElementById('deviceName').value.trim(),
    ip: document.getElementById('deviceIp').value.trim(),
    port: document.getElementById('devicePort').value.trim(),
    type: document.getElementById('deviceType').value,
    location: document.getElementById('deviceLocation').value.trim(),
    status: document.getElementById('deviceStatus').value,
    uptime: existing?.uptime || '-',
    lastCheck: existing?.lastCheck || 'Not checked yet',
    latencyMs: existing?.latencyMs ?? null
  };

  if (!payload.name || !payload.ip) return;

  if (id) {
    devices = devices.map(d => d.id === id ? { ...d, ...payload } : d);
  } else {
    devices.unshift({ id: makeId(), ...payload });
  }

  saveDevices();
  renderStats();
  renderDevices();
  renderCharts();
  closeDeviceModal();
}

function handleTableAction(event) {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  const device = devices.find(d => d.id === id);
  if (!device) return;

  if (action === 'edit') {
    openDeviceModal(device);
  }

  if (action === 'delete') {
    const ok = confirm(`Delete device "${device.name}"?`);
    if (!ok) return;
    devices = devices.filter(d => d.id !== id);
    saveDevices();
    renderStats();
    renderDevices();
    renderCharts();
  }
}

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => setPage(btn.dataset.page));
  });

  document.getElementById('searchInput').addEventListener('input', (e) => {
    state.query = normalize(e.target.value.trim());
    renderDevices();
    // If user searches from settings page, jump to devices view
    if (state.page === 'settings' && state.query) {
      setPage('devices');
    }
  });

  document.getElementById('statusFilter').addEventListener('change', (e) => {
    state.statusFilter = e.target.value;
    renderDevices();
  });

  document.getElementById('refreshBtn').addEventListener('click', refreshData);

  document.getElementById('siteName').addEventListener('input', (e) => {
    const name = e.target.value.trim() || 'Network Monitor';
    document.querySelector('.brand-name').textContent = name;
    document.title = name;
  });

  document.getElementById('addDeviceBtn').addEventListener('click', () => openDeviceModal());
  document.getElementById('closeModalBtn').addEventListener('click', closeDeviceModal);
  document.getElementById('cancelModalBtn').addEventListener('click', closeDeviceModal);
  document.getElementById('modalBackdrop').addEventListener('click', closeDeviceModal);
  document.getElementById('deviceForm').addEventListener('submit', upsertDeviceFromForm);
  document.getElementById('deviceTableBody').addEventListener('click', handleTableAction);
  const resetMapBtn = document.getElementById('resetMapBtn');
  if (resetMapBtn) resetMapBtn.addEventListener('click', resetMapLayout);

  const trafficToggleBtn = document.getElementById('trafficToggleBtn');
  if (trafficToggleBtn) {
    trafficToggleBtn.addEventListener('click', () => {
      liveTrafficEnabled = !liveTrafficEnabled;
      trafficToggleBtn.textContent = `Live Traffic: ${liveTrafficEnabled ? 'ON' : 'OFF'}`;
      renderMap();
      if (liveTrafficEnabled) startTrafficUpdates(); else stopTrafficUpdates();
    });
  }

  const mapSelect = document.getElementById('mapSelect');
  if (mapSelect) mapSelect.addEventListener('change', (e) => { setActiveMap(e.target.value); renderMap(); });

  const newMapBtn = document.getElementById('newMapBtn');
  if (newMapBtn) newMapBtn.addEventListener('click', () => {
    const name = prompt('Enter a name for the new map:', `Map ${maps.length + 1}`);
    if (!name) return;
    const m = { id: makeId(), name: name.trim(), devices: [] };
    maps.push(m);
    saveMaps();
    setActiveMap(m.id);
    renderMap();
  });

  const deleteMapBtn = document.getElementById('deleteMapBtn');
  if (deleteMapBtn) deleteMapBtn.addEventListener('click', () => {
    const active = getActiveMap();
    if (!active) return;
    if (maps.length <= 1) { alert('You must keep at least one map.'); return; }
    if (!confirm(`Delete map "${active.name}"?`)) return;
    maps = maps.filter(m => m.id !== active.id);
    saveMaps();
    setActiveMap(maps[0].id);
    renderMap();
  });

  const addDeviceToMapBtn = document.getElementById('addDeviceToMapBtn');
  if (addDeviceToMapBtn) addDeviceToMapBtn.addEventListener('click', () => {
    const active = getActiveMap();
    if (!active) return;
    const deviceId = document.getElementById('mapDeviceSelect').value;
    const port = document.getElementById('mapDevicePort').value.trim();
    if (!deviceId) return;
    if (active.devices.some(x => x.deviceId === deviceId)) return;
    active.devices.push({ deviceId, port });
    saveMaps();
    document.getElementById('mapDevicePort').value = '';
    renderMap();
  });

  const mapDeviceList = document.getElementById('mapDeviceList');
  if (mapDeviceList) mapDeviceList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-map-device]');
    if (!btn) return;
    const active = getActiveMap();
    if (!active) return;
    active.devices = active.devices.filter(x => x.deviceId !== btn.dataset.removeMapDevice);
    saveMaps();
    renderMap();
  });

  window.addEventListener('resize', () => {
    if (state.page === 'map') {
      drawMapLinks();
    }
  });

  document.addEventListener('click', (e) => {
    const menu = document.getElementById('contextMenu');
    if (menu && !menu.contains(e.target)) hideContextMenu();
  });
  document.addEventListener('scroll', hideContextMenu, true);

  const menu = document.getElementById('contextMenu');
  if (menu) {
    menu.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-menu]');
      if (btn) handleContextMenuAction(btn.dataset.menu);
    });
  }
}

function init() {
  bindEvents();
  renderStats();
  renderDevices();
  renderAlerts();
  renderCharts();
  renderMap();
  updateLastUpdated();
  setPage('dashboard');
  if (liveTrafficEnabled) startTrafficUpdates();
}

document.addEventListener('DOMContentLoaded', init);
