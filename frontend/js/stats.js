

const statsState = {
  lbMetric:   'goals',
  lbGroup:    'player',
  distMetric: 'rating',
  season:     '',      
  loaded:     false,
};

async function initStats() {
  if (statsState.loaded) return;
  statsState.loaded = true;
  await loadDashboard();
  await Promise.all([loadTopPerformers(), loadLeaderboard(), loadDistribution()]);
  bindStatsTabs();
}



async function loadDashboard() {
  try {
    const d = await api.getDashboard();

    // Season breakdown cards ($unwind result)
    document.getElementById('season-cards').innerHTML =
      (d.bySeason || []).filter(s => s._id).map(s => `
        <div class="season-card">
          <div class="season-card-name">${s._id}</div>
          <div class="season-card-stats">
            <div class="lc-stat"><span class="lc-val">${s.playerCount}</span><span class="lc-lbl">Players</span></div>
            <div class="lc-stat"><span class="lc-val">${s.totalGoals}</span><span class="lc-lbl">Goals</span></div>
            <div class="lc-stat"><span class="lc-val">${s.totalAssists}</span><span class="lc-lbl">Assists</span></div>
            <div class="lc-stat"><span class="lc-val">${s.avgGoals ? s.avgGoals.toFixed(1) : '–'}</span><span class="lc-lbl">Avg Goals</span></div>
          </div>
        </div>`).join('');

    // Build season selector tabs from data
    buildSeasonTabs((d.bySeason || []).map(s => s._id).filter(Boolean));

  } catch (err) {
    console.error('Dashboard load failed:', err);
  }
}

function buildSeasonTabs(seasons) {
  const container = document.getElementById('season-selector');
  if (!container) return;

  container.innerHTML = [
    { label: 'All Seasons', value: '' },
    ...seasons.map(s => ({ label: s, value: s })),
  ].map(({ label, value }) => `
    <button class="tab-btn ${value === statsState.season ? 'active' : ''}" data-value="${value}">
      ${label}
    </button>`).join('');

  container.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      statsState.season = btn.dataset.value;
      // Update season label shown next to section titles
      const label = statsState.season || 'All Seasons';
      document.querySelectorAll('.season-ctx').forEach(el => el.textContent = label);
      // Reload all season-sensitive panels
      Promise.all([loadTopPerformers(), loadLeaderboard(), loadDistribution()]);
    });
  });
}

// ── Top Performers (season-aware, uses /leaderboard endpoint) ─────────────────

async function loadTopPerformers() {
  renderMiniListSkeleton('top-scorers-list');
  renderMiniListSkeleton('top-assists-list');
  renderMiniListSkeleton('top-rated-list');

  const season = statsState.season;
  try {
    const [scorers, assists, rated] = await Promise.all([
      api.getLeaderboard('goals',   'player', 5, season),
      api.getLeaderboard('assists', 'player', 5, season),
      api.getLeaderboard('rating',  'player', 5, ''),  // rating always from current
    ]);
    renderMiniList('top-scorers-list', scorers.data, 'Goals');
    renderMiniList('top-assists-list', assists.data,  'Assists');
    renderMiniList('top-rated-list',   rated.data,    'Rating');
  } catch (err) {
    console.error('Top performers load failed:', err);
  }
}

function renderMiniListSkeleton(elId) {
  const el = document.getElementById(elId);
  if (el) el.innerHTML = Array.from({ length: 5 }, () =>
    `<div class="mini-row"><div class="skeleton" style="height:36px;width:100%;border-radius:8px"></div></div>`
  ).join('');
}

function renderMiniList(elId, players, metricLabel) {
  const el = document.getElementById(elId);
  if (!el || !players?.length) return;
  el.innerHTML = players.map((p, i) => `
    <div class="mini-row" onclick="openProfile('${p.slug}')">
      <span class="mini-rank">${i + 1}</span>
      <div class="mini-avatar">${initials(p.name)}</div>
      <div class="mini-info">
        <div class="mini-name">${p.name}</div>
        <div class="mini-sub">${p.club ?? ''}</div>
      </div>
      <div class="mini-val">${fmtVal(p.value)}</div>
    </div>`).join('');
}

// ── Leaderboard ($group, season-aware) ───────────────────────────────────────

async function loadLeaderboard() {
  const el = document.getElementById('leaderboard-content');
  el.innerHTML = `<div class="loading-grid"><div class="skeleton" style="height:320px"></div></div>`;
  try {
    const { group, data } = await api.getLeaderboard(
      statsState.lbMetric, statsState.lbGroup, 10, statsState.season
    );

    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><span class="empty-icon">📊</span><h3>No data for this season/metric</h3></div>`;
      return;
    }

    if (group === 'player') {
      el.innerHTML = `<div class="lb-table">${
        data.map((p, i) => `
          <div class="lb-row" onclick="openProfile('${p.slug}')">
            <span class="lb-rank ${i < 3 ? 'lb-rank-top' : ''}">${i + 1}</span>
            <div class="lb-avatar">${initials(p.name)}</div>
            <div class="lb-info">
              <div class="lb-name">${p.name}</div>
              <div class="lb-sub">${p.club ?? ''}</div>
            </div>
            <span class="lb-badge">${p.position ?? ''}</span>
            <div class="lb-value">${fmtVal(p.value)}</div>
          </div>`).join('')
      }</div>`;
    } else {
      el.innerHTML = `<div class="lb-table">${
        data.map((row, i) => `
          <div class="lb-row">
            <span class="lb-rank ${i < 3 ? 'lb-rank-top' : ''}">${i + 1}</span>
            <div class="lb-info" style="margin-left:8px">
              <div class="lb-name">${row.group ?? 'Unknown'}</div>
              <div class="lb-sub">${row.playerCount} players · Best: ${row.topPlayer?.name ?? '–'}</div>
            </div>
            <div class="lb-group-stats">
              <div class="lg-stat"><span>${fmtVal(row.total)}</span><small>Total</small></div>
              <div class="lg-stat"><span>${fmtVal(row.avg)}</span><small>Avg</small></div>
              <div class="lg-stat"><span>${fmtVal(row.max)}</span><small>Best</small></div>
            </div>
          </div>`).join('')
      }</div>`;
    }
  } catch (err) {
    el.innerHTML = `<p style="color:var(--red);padding:20px">${err.message}</p>`;
  }
}

// ── Distribution ($bucket, season-aware) ─────────────────────────────────────

async function loadDistribution() {
  const el = document.getElementById('distribution-content');
  el.innerHTML = `<div class="loading-grid"><div class="skeleton" style="height:240px"></div></div>`;
  try {
    const { buckets } = await api.getDistribution(statsState.distMetric, statsState.season);
    if (!buckets.length) { el.innerHTML = `<div class="empty-state">No data</div>`; return; }

    const maxCount = Math.max(...buckets.map(b => b.count));
    el.innerHTML = `
      <div class="dist-chart">
        ${buckets.map(b => {
          const pct = maxCount > 0 ? (b.count / maxCount * 100) : 0;
          return `
            <div class="dist-bar-group">
              <div class="dist-count">${b.count}</div>
              <div class="dist-bar-track">
                <div class="dist-bar-fill" style="height:${pct}%"></div>
              </div>
              <div class="dist-label">${b.label}</div>
            </div>`;
        }).join('')}
      </div>`;
  } catch (err) {
    el.innerHTML = `<p style="color:var(--red);padding:20px">${err.message}</p>`;
  }
}

// ── Tab bindings ──────────────────────────────────────────────────────────────

function bindStatsTabs() {
  bindTabGroup('lb-metric-tabs', (val) => { statsState.lbMetric  = val; loadLeaderboard();  });
  bindTabGroup('lb-group-tabs',  (val) => { statsState.lbGroup   = val; loadLeaderboard();  });
  bindTabGroup('dist-tabs',      (val) => { statsState.distMetric = val; loadDistribution(); });
}

function bindTabGroup(containerId, onChange) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      onChange(btn.dataset.value);
    });
  });
}

// ── Utility ───────────────────────────────────────────────────────────────────

function fmtVal(v) {
  if (v == null) return '–';
  return Number.isInteger(v) ? v : (+v).toFixed(1);
}
