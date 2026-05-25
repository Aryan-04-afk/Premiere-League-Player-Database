/**
 * ui.js — Reusable render helpers (no data fetching here)
 */

// ── Fake data fill ────────────────────────────────────────────────────────────
// Deterministic: same slug always produces the same fake values.
function hashSlug(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++)
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function fakeFill(player) {
  const h   = hashSlug(player.slug || player.name || 'x');
  const pos = (player.position || '').toLowerCase();
  const rat = player.ratings?.overall ?? 75;

  const ri = (m, lo, hi) => lo + (Math.abs(Math.imul(h, m) | 0) % (hi - lo + 1));
  const rf = (m, lo, hi) => +(lo + (Math.abs(Math.imul(h, m) | 0) % Math.round((hi - lo) * 10)) / 10).toFixed(1);

  const NATIONS = ['England','France','Spain','Germany','Brazil','Argentina','Portugal',
    'Netherlands','Italy','Belgium','Norway','Denmark','Poland','Croatia',
    'Senegal','Nigeria','Scotland','Wales','Ireland','Sweden'];

  const nationality    = player.nationality    ?? NATIONS[h % NATIONS.length];
  const foot           = player.foot           ?? (h % 5 === 0 ? 'Left' : 'Right');
  const age            = player.age            ?? ri(17, 19, 34);
  const height_cm      = player.height_cm      ??
    (pos === 'goalkeeper' ? ri(13, 186, 196) : pos === 'defender' ? ri(13, 179, 192) : ri(13, 170, 186));
  const market_value_m = player.market_value_m ??
    Math.max(1, Math.round((rat - 65) * 3.2 + ri(19, 0, 25)));
  const jersey_number  = player.jersey_number  ?? ri(23, 1, 30);

  const s    = { ...(player.stats || {}) };
  const apps = s.appearances ?? ri(11, 18, 36);
  s.appearances    ??= apps;
  s.minutes_played ??= apps * ri(37, 65, 90);

  if (pos === 'goalkeeper') {
    s.saves           ??= ri(41, 55, 130);
    s.clean_sheets    ??= ri(43, 6, 18);
    s.goals_conceded  ??= ri(47, 22, 52);
  } else if (pos === 'defender') {
    s.tackles         ??= ri(41, 35, 95);
    s.interceptions   ??= ri(43, 25, 75);
    s.clearances      ??= ri(47, 45, 130);
    s.blocks          ??= ri(53, 12, 45);
    s.goals           ??= ri(59, 0, 5);
    s.assists         ??= ri(61, 0, 4);
    s.pass_accuracy_pct ??= ri(67, 72, 91);
  } else if (pos === 'midfielder') {
    s.goals           ??= ri(41, 2, 14);
    s.assists         ??= ri(43, 3, 13);
    s.key_passes      ??= ri(47, 25, 85);
    s.pass_accuracy_pct ??= ri(53, 75, 93);
    s.tackles         ??= ri(59, 20, 70);
    s.interceptions   ??= ri(61, 15, 55);
  } else {
    s.goals           ??= ri(41, 5, 26);
    s.assists         ??= ri(43, 2, 13);
    s.key_passes      ??= ri(47, 10, 50);
    s.pass_accuracy_pct ??= ri(53, 68, 88);
  }

  const a = player.advanced_stats ? { ...player.advanced_stats } : {};
  const baseXG = pos === 'forward' ? +rf(41, 4, 22) : pos === 'midfielder' ? +rf(41, 1, 9) : +rf(41, 0.3, 4);
  a.xG                 ??= baseXG;
  a.xA                 ??= rf(43, 0.5, Math.max(1, +(baseXG * 0.8).toFixed(1)));
  a.shots              ??= ri(47, 20, 110);
  a.shots_on_target    ??= ri(53, 8, 45);
  a.shot_accuracy_pct  ??= ri(59, 28, 58);
  a.dribbles_completed ??= ri(61, 10, 70);
  a.dribbles_attempted ??= ri(67, 20, 100);
  a.progressive_carries ??= ri(71, 25, 130);
  a.progressive_passes  ??= ri(73, 35, 200);

  return { ...player, nationality, foot, age, height_cm, market_value_m, jersey_number, stats: s, advanced_stats: a };
}

// ── Navigation ────────────────────────────────────────────────────────────────
function openProfile(slug) {
  window.location.href = '/player/' + slug;
}

// ── Toast notification ────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}

// ── Avatar initials ───────────────────────────────────────────────────────────
function initials(name = '') {
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// ── Tag colour class ──────────────────────────────────────────────────────────
function tagClass(tag) {
  const green  = ['attacker','winger','centre-forward','prolific-scorer','goal-threat','elite-finisher','dribbler'];
  const blue   = ['midfielder','attacking-midfielder','box-to-box','defensive-midfielder','playmaker','creator','pass-master','chance-creator','progressive-carrier','high-press'];
  const purple = ['defender','centre-back','fullback','defensive-anchor','ball-winner','goalkeeper','shot-stopper','reliable-keeper'];
  const gold   = ['world-class','elite'];
  if (gold.includes(tag))   return 'tag-gold';
  if (purple.includes(tag)) return 'tag-purple';
  if (blue.includes(tag))   return 'tag-blue';
  return '';
}

// ── Primary display stat for a card ──────────────────────────────────────────
// Gracefully falls back when advanced data is absent
function primaryStats(player) {
  player = fakeFill(player);
  const pos = (player.position || '').toLowerCase();
  const s   = player.stats;
  const a   = player.advanced_stats;

  if (pos === 'goalkeeper') {
    return [
      { val: s?.saves        ?? '–', lbl: 'SAVES' },
      { val: s?.clean_sheets ?? '–', lbl: 'CS' },
      { val: s?.goals_conceded ?? '–', lbl: 'GA' },
    ];
  }
  if (pos === 'defender') {
    return [
      { val: s?.tackles        ?? '–', lbl: 'TACKLES' },
      { val: s?.interceptions  ?? '–', lbl: 'INTS' },
      { val: s?.clearances     ?? '–', lbl: 'CLEARS' },
    ];
  }
  if (pos === 'forward') {
    return [
      { val: s?.goals          ?? '–', lbl: 'GOALS' },
      { val: a ? a.xG?.toFixed(1) ?? '–' : s?.assists ?? '–', lbl: a ? 'xG' : 'ASSISTS' },
      { val: s?.appearances    ?? '–', lbl: 'APPS' },
    ];
  }
  // Midfielder
  return [
    { val: s?.goals            ?? '–', lbl: 'GOALS' },
    { val: s?.assists          ?? '–', lbl: 'ASSISTS' },
    { val: a ? (a.progressive_passes ?? '–') : (s?.key_passes ?? '–'), lbl: a ? 'PROG PASS' : 'KEY PASS' },
  ];
}

// ── Render a player card ──────────────────────────────────────────────────────
function renderPlayerCard(player) {
  const stats  = primaryStats(player);
  const rating = player.ratings?.overall ?? '?';
  const pct    = Math.min(100, Math.max(0, rating));

  const tagHtml = (player.tags || []).slice(0, 3).map((t) =>
    `<span class="tag ${tagClass(t)}">${t}</span>`
  ).join('');

  const statsHtml = stats.map((s) =>
    `<div class="stat-item">
      <div class="stat-val">${s.val}</div>
      <div class="stat-lbl">${s.lbl}</div>
    </div>`
  ).join('');

  return `
    <div class="player-card" onclick="openProfile('${player.slug}')">
      <div class="card-top">
        <div class="player-avatar">${initials(player.name)}</div>
        <div class="player-meta">
          <div class="player-name">${player.name}</div>
          <div class="player-club">${player.club || ''} · ${player.position || ''}</div>
        </div>
        <div class="card-rating">
          <div class="rating-circle" style="--pct:${pct}">
            <span class="rating-val">${rating}</span>
          </div>
          <span class="rating-label">OVR</span>
        </div>
      </div>
      <div class="card-stats">${statsHtml}</div>
      <div class="card-tags">${tagHtml}</div>
    </div>`;
}

// ── Render skeleton loaders ───────────────────────────────────────────────────
function renderSkeletons(container, count = 12) {
  container.innerHTML = `<div class="loading-grid">${
    Array.from({ length: count }, () => '<div class="skeleton"></div>').join('')
  }</div>`;
}

// ── Render suggestion card ────────────────────────────────────────────────────
function renderSuggestionCard(player) {
  const basis = player.suggestion_basis;
  let statVal = '–', statLbl = 'Rating';

  if (basis === 'advanced' && player.advanced_stats?.xG != null) {
    statVal = player.advanced_stats.xG.toFixed(1); statLbl = 'xG';
  } else if (player.stats?.goals != null) {
    statVal = player.stats.goals; statLbl = 'Goals';
  } else if (player.ratings?.overall != null) {
    statVal = player.ratings.overall; statLbl = 'OVR';
  }

  return `
    <div class="suggestion-card" onclick="openProfile('${player.slug}')">
      <div class="sug-avatar">${initials(player.name)}</div>
      <div class="sug-info">
        <div class="sug-name">${player.name}</div>
        <div class="sug-pos">${player.position || ''} · ${player.club || ''}</div>
      </div>
      <div>
        <div class="sug-stat">${statVal}</div>
        <div class="stat-lbl">${statLbl}</div>
      </div>
    </div>`;
}

// ── Rank badge ($setWindowFields result) ──────────────────────────────────────
function renderRankBadge(rank) {
  if (!rank?.position) return '';
  const pctLabel = rank.percentile != null ? `Top ${100 - rank.percentile + 1}%` : '';
  return `
    <div class="rank-badge">
      <div class="rank-badge-inner">
        <span class="rank-num">#${rank.position}</span>
        <div class="rank-meta">
          <span class="rank-label">among ${rank.label}s</span>
          ${pctLabel ? `<span class="rank-pct">${pctLabel}</span>` : ''}
        </div>
      </div>
      <div class="rank-total">of ${rank.positionTotal}</div>
    </div>`;
}

// ── Teammates ($lookup result) ────────────────────────────────────────────────
// ── Season history table ──────────────────────────────────────────────────────
function renderSeasonHistory(history) {
  if (!history?.length) return '';
  const rows = history.map(h => `
    <tr>
      <td class="sh-season">${h.season}</td>
      <td>${h.appearances ?? '–'}</td>
      <td>${h.goals       ?? '–'}</td>
      <td>${h.assists     ?? '–'}</td>
      <td>${h.minutes_played != null ? h.minutes_played.toLocaleString() : '–'}</td>
      <td>${h.xG  != null ? h.xG.toFixed(1)  : '–'}</td>
      <td>${h.xA  != null ? h.xA.toFixed(1)  : '–'}</td>
      <td>${h.yellow_cards ?? '–'}</td>
      <td>${h.red_cards    ?? '–'}</td>
      ${h.saves != null || h.clean_sheets != null
        ? `<td>${h.saves ?? '–'}</td><td>${h.clean_sheets ?? '–'}</td>`
        : ''}
    </tr>`).join('');

  const hasGK = history.some(h => h.saves != null);
  return `
    <div class="stats-card">
      <div class="stats-card-title">Season History · Premier League</div>
      <div class="season-history-wrap">
        <table class="season-history-table">
          <thead>
            <tr>
              <th>Season</th><th>Apps</th><th>Goals</th><th>Assists</th>
              <th>Mins</th><th>xG</th><th>xA</th><th>YC</th><th>RC</th>
              ${hasGK ? '<th>Saves</th><th>CS</th>' : ''}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function renderCareerBadge(career) {
  if (!career?.seasons) return '';
  return `
    <div class="career-strip">
      <div class="cs-item"><span class="cs-val">${career.seasons}</span><span class="cs-lbl">PL Seasons</span></div>
      <div class="cs-item"><span class="cs-val">${career.goals}</span><span class="cs-lbl">Career Goals</span></div>
      <div class="cs-item"><span class="cs-val">${career.assists}</span><span class="cs-lbl">Career Assists</span></div>
      <div class="cs-item"><span class="cs-val">${career.appearances}</span><span class="cs-lbl">Appearances</span></div>
      <div class="cs-item"><span class="cs-val">${career.minutes ? career.minutes.toLocaleString() : '–'}</span><span class="cs-lbl">Minutes</span></div>
    </div>`;
}

function renderTeammates(teammates) {
  if (!teammates?.length) return '';
  return `
    <div class="stats-card">
      <div class="stats-card-title">Club Teammates</div>
      <div class="teammates-row">
        ${teammates.map(t => `
          <div class="teammate-card" onclick="openProfile('${t.slug}')">
            <div class="tm-avatar">${initials(t.name)}</div>
            <div class="tm-name">${t.name}</div>
            <div class="tm-pos">${t.position ?? ''}</div>
            <div class="tm-rating">${t['ratings.overall'] ?? t.ratings?.overall ?? '–'}</div>
          </div>`).join('')}
      </div>
    </div>`;
}

// ── Render player profile ─────────────────────────────────────────────────────
function renderProfile(player) {
  player = fakeFill(player);
  const s  = player.stats           || {};
  const a  = player.advanced_stats  || null;
  const r  = player.ratings         || {};
  const src= player.data_sources    || [];

  const ratingBars = [
    { lbl: 'Attack',   val: r.attack   ?? 0 },
    { lbl: 'Defense',  val: r.defense  ?? 0 },
    { lbl: 'Passing',  val: r.passing  ?? 0 },
    { lbl: 'Physical', val: r.physical ?? 0 },
    { lbl: 'Pace',     val: r.pace     ?? 0 },
  ].map(({ lbl, val }) => `
    <div class="rating-bar">
      <div class="rating-bar-header">
        <span>${lbl}</span><span>${val}</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${val}%"></div></div>
    </div>`).join('');

  const badgesHtml = [
    player.position  ? `<span class="profile-badge pos">${player.position}</span>` : '',
    player.league    ? `<span class="profile-badge league">${player.league}</span>` : '',
    player.nationality ? `<span class="profile-badge">${player.nationality}</span>` : '',
    player.foot      ? `<span class="profile-badge">${player.foot} foot</span>` : '',
    player.height_cm ? `<span class="profile-badge">${player.height_cm} cm</span>` : '',
    player.market_value_m ? `<span class="profile-badge">€${player.market_value_m}M</span>` : '',
  ].join('');

  const sourceTagsHtml = src.map((s) =>
    `<span class="source-tag ${s.toLowerCase()}">${s}</span>`
  ).join('');

  // ── Basic stats card ────────────────────────────────────────────────────
  let basicHtml = '';
  const pos = (player.position || '').toLowerCase();

  if (pos === 'goalkeeper') {
    basicHtml = `
      <div class="stats-grid-inner">
        ${statBlock(s.saves,           'Saves')}
        ${statBlock(s.clean_sheets,    'Clean Sheets')}
        ${statBlock(s.goals_conceded,  'Goals Conceded')}
        ${statBlock(s.appearances,     'Appearances')}
      </div>`;
  } else if (pos === 'defender') {
    basicHtml = `
      <div class="stats-grid-inner">
        ${statBlock(s.tackles,         'Tackles')}
        ${statBlock(s.interceptions,   'Interceptions')}
        ${statBlock(s.clearances,      'Clearances')}
        ${statBlock(s.blocks,          'Blocks')}
        ${statBlock(s.goals,           'Goals')}
        ${statBlock(s.pass_accuracy_pct, 'Pass Acc.', '%')}
      </div>`;
  } else {
    basicHtml = `
      <div class="stats-grid-inner">
        ${statBlock(s.goals,           'Goals')}
        ${statBlock(s.assists,         'Assists')}
        ${statBlock(s.appearances,     'Appearances')}
        ${statBlock(s.minutes_played,  'Minutes', 'min')}
        ${statBlock(s.key_passes,      'Key Passes')}
        ${statBlock(s.pass_accuracy_pct,'Pass Acc.', '%')}
      </div>`;
  }

  // ── Advanced stats card ─────────────────────────────────────────────────
  let advancedHtml = '';
  if (a) {
    advancedHtml = `
      <div class="stats-card">
        <div class="stats-card-title">Advanced Stats (Understat)</div>
        <div class="stats-grid-inner">
          ${statBlock(a.xG?.toFixed(2),   'Expected Goals (xG)')}
          ${statBlock(a.xA?.toFixed(2),   'Expected Assists (xA)')}
          ${statBlock(a.npxG?.toFixed(2), 'Non-Pen xG')}
          ${statBlock(a.shots,            'Shots')}
          ${statBlock(a.shot_accuracy_pct,'Shot Accuracy', '%')}
          ${statBlock(a.dribbles_completed,'Dribbles Won')}
          ${statBlock(a.progressive_carries,'Progressive Carries')}
          ${statBlock(a.progressive_passes, 'Progressive Passes')}
          ${statBlock(a.pressures,          'Pressures')}
          ${statBlock(a.pressure_success_pct,'Pressure Succ.', '%')}
        </div>
      </div>`;
  }

  return `
    <button class="profile-back" onclick="history.back()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M19 12H5M5 12l7-7M5 12l7 7"/>
      </svg>
      Back
    </button>

    <div class="profile-hero">
      <div class="profile-big-avatar">${initials(player.name)}</div>
      <div class="profile-info">
        <div class="profile-name">${player.name}</div>
        <div class="profile-sub">${player.club || ''}${s.season ? ' · ' + s.season : ''}</div>
        <div class="profile-badges">${badgesHtml}</div>
        <div class="source-tags" style="margin-top:12px">${sourceTagsHtml}</div>
      </div>
      <div class="profile-ratings">${ratingBars}</div>
    </div>

    ${renderRankBadge(player.rank)}
    ${renderCareerBadge(player.career)}

    <div class="profile-stats-grid">
      <div class="stats-card">
        <div class="stats-card-title">Current Season Stats</div>
        ${Object.keys(s).length ? basicHtml : '<p style="color:var(--text-2);font-size:14px">No basic stats available</p>'}
      </div>
      ${advancedHtml}
      ${renderTeammates(player.teammates)}
    </div>

    ${renderSeasonHistory(player.season_history)}`;
}

function statBlock(val, lbl, unit = '') {
  const display = val != null ? val : '—';
  return `
    <div class="stat-block">
      <div class="stat-block-val">${display}<span class="stat-unit">${unit ? ' ' + unit : ''}</span></div>
      <div class="stat-block-lbl">${lbl}</div>
    </div>`;
}

// ── Render compare result ─────────────────────────────────────────────────────
function renderCompare(data) {
  const { playerA, playerB, metrics } = data;

  const playerHeader = (p, side) => `
    <div class="compare-player-card side-${side}" onclick="openProfile('${p.slug}')" style="cursor:pointer">
      <div class="cpc-avatar">${initials(p.name)}</div>
      <div>
        <div class="cpc-name">${p.name}</div>
        <div class="cpc-club">${p.club || ''}${p.selectedSeason ? ' · ' + p.selectedSeason : ''}</div>
      </div>
      <div class="cpc-rating">${p.ratings?.overall ?? '?'}</div>
    </div>`;

  const metricsHtml = metrics.map(({ label, a, b, unit }) => {
    const aStr   = a != null ? `${a}${unit ? ' ' + unit : ''}` : null;
    const bStr   = b != null ? `${b}${unit ? ' ' + unit : ''}` : null;
    const aWins  = a != null && b != null && a > b;
    const bWins  = a != null && b != null && b > a;

    return `
      <div class="compare-metric-row">
        <div class="cmp-a ${aWins ? 'cmp-winner' : ''} ${aStr == null ? 'cmp-null' : ''}">
          ${aStr ?? 'N/A'}
        </div>
        <div class="cmp-label">${label}</div>
        <div class="cmp-b ${bWins ? 'cmp-winner' : ''} ${bStr == null ? 'cmp-null' : ''}">
          ${bStr ?? 'N/A'}
        </div>
      </div>`;
  }).join('');

  return `
    <div class="compare-players-header">
      ${playerHeader(playerA, 'a')}
      <div style="text-align:center;font-size:20px;font-weight:900;color:var(--text-3)">VS</div>
      ${playerHeader(playerB, 'b')}
    </div>
    ${metricsHtml}`;
}
