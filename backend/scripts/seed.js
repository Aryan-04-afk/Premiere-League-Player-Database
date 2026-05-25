/**
 * seed.js — Premier League player ETL pipeline (2021/22 – 2024/25)
 *
 * Sources:
 *   1. FPL API            — 2024/25 current season (bootstrap-static)
 *   2. Vaastav FPL CSVs   — 2023/24, 2022/23, 2021/22
 *      github.com/vaastav/Fantasy-Premier-League
 *
 * Each player document stores:
 *   - stats        : most recent season they appeared in
 *   - season_history: array of all season stat snapshots, newest first
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Player   = require('../models/Player');

// ── Constants ─────────────────────────────────────────────────────────────────
const SEASON_CURRENT  = '2025/26';
const FPL_MIN_MINUTES = 90;

const HISTORICAL_SEASONS = [
  { label: '2024/25', path: '2024-25' },
  { label: '2023/24', path: '2023-24' },
  { label: '2022/23', path: '2022-23' },
  { label: '2021/22', path: '2021-22' },
];

const VAASTAV_BASE = 'https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': '*/*',
  'Referer': 'https://fantasy.premierleague.com/',
  'Origin': 'https://fantasy.premierleague.com',
};

const ELEMENT_TYPES = new Map([[1, 'Goalkeeper'], [2, 'Defender'], [3, 'Midfielder'], [4, 'Forward']]);

// ── Utilities ─────────────────────────────────────────────────────────────────

const slugify = (name) =>
  name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function normalizeName(name) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compact season snapshot stored in season_history */
function statsSnapshot(stats) {
  return {
    season:         stats.season,
    appearances:    stats.appearances,
    goals:          stats.goals,
    assists:        stats.assists,
    minutes_played: stats.minutes_played,
    yellow_cards:   stats.yellow_cards,
    red_cards:      stats.red_cards,
    saves:          stats.saves,
    clean_sheets:   stats.clean_sheets,
    goals_conceded: stats.goals_conceded,
    bonus:          stats.bonus,
    xG:             stats.xG,
    xA:             stats.xA,
  };
}

// ── Source 1: FPL API (2024/25) ───────────────────────────────────────────────

async function fetchFPL() {
  console.log('  Fetching FPL bootstrap-static…');
  const res = await fetch('https://fantasy.premierleague.com/api/bootstrap-static/', {
    headers: BROWSER_HEADERS,
  });
  if (!res.ok) throw new Error(`FPL API returned HTTP ${res.status}`);
  return res.json();
}

function buildFPLPlayer(el, teamsMap, typesMap, season) {
  const name     = `${el.first_name} ${el.second_name}`.trim();
  const position = typesMap.get(el.element_type) ?? 'Unknown';
  const club     = teamsMap.get(el.team)?.name ?? 'Unknown';
  const appearances = el.minutes > 0 ? Math.round(el.minutes / 90) : 0;

  const xGVal = parseFloat(el.expected_goals);
  const xAVal = parseFloat(el.expected_assists);

  const stats = {
    season,
    appearances,
    goals:          el.goals_scored    ?? 0,
    assists:        el.assists         ?? 0,
    minutes_played: el.minutes         ?? 0,
    yellow_cards:   el.yellow_cards    ?? 0,
    red_cards:      el.red_cards       ?? 0,
    saves:          el.saves           ?? 0,
    clean_sheets:   el.clean_sheets    ?? 0,
    goals_conceded: el.goals_conceded  ?? 0,
    bonus:          el.bonus           ?? 0,
    xG:             isNaN(xGVal) ? undefined : xGVal,
    xA:             isNaN(xAVal) ? undefined : xAVal,
  };

  const posDetailMap = { Goalkeeper: 'GK', Defender: 'CB', Midfielder: 'CM', Forward: 'CF' };

  return {
    name,
    slug:            slugify(name),
    position,
    position_detail: posDetailMap[position] ?? undefined,
    club,
    league:          'Premier League',
    stats,
  };
}

// ── Source 2: Vaastav CSV (historical seasons) ────────────────────────────────

function parseCSV(text) {
  const lines = text.replace(/\r/g, '').trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).filter(l => l.trim()).map(line => {
    const vals = line.split(',');
    const obj  = {};
    headers.forEach((h, i) => { obj[h] = (vals[i] ?? '').trim(); });
    return obj;
  });
}

function csvRowToElement(row) {
  return {
    first_name:       row.first_name  || '',
    second_name:      row.second_name || '',
    element_type:     parseInt(row.element_type) || 0,
    team:             parseInt(row.team)          || 0,
    minutes:          parseInt(row.minutes)       || 0,
    goals_scored:     parseInt(row.goals_scored)  || 0,
    assists:          parseInt(row.assists)        || 0,
    clean_sheets:     parseInt(row.clean_sheets)  || 0,
    goals_conceded:   parseInt(row.goals_conceded)|| 0,
    yellow_cards:     parseInt(row.yellow_cards)  || 0,
    red_cards:        parseInt(row.red_cards)     || 0,
    saves:            parseInt(row.saves)         || 0,
    bonus:            parseInt(row.bonus)         || 0,
    expected_goals:   row.expected_goals  || undefined,
    expected_assists: row.expected_assists || undefined,
  };
}

async function fetchVaastavSeason(seasonLabel, seasonPath) {
  const base = `${VAASTAV_BASE}/${seasonPath}`;
  console.log(`  Fetching vaastav CSVs for ${seasonLabel}…`);

  const [playersRes, teamsRes] = await Promise.all([
    fetch(`${base}/players_raw.csv`, { headers: BROWSER_HEADERS }),
    fetch(`${base}/teams.csv`,       { headers: BROWSER_HEADERS }),
  ]);

  if (!playersRes.ok) throw new Error(`HTTP ${playersRes.status} fetching players_raw.csv`);
  if (!teamsRes.ok)   throw new Error(`HTTP ${teamsRes.status} fetching teams.csv`);

  const [playersCsv, teamsCsv] = await Promise.all([
    playersRes.text(), teamsRes.text(),
  ]);

  const teamsArr = parseCSV(teamsCsv);
  const teamsMap = new Map(teamsArr.map(t => [parseInt(t.id), { name: t.name }]));
  const players  = parseCSV(playersCsv);

  return { players, teamsMap };
}

// ── Tag generator ─────────────────────────────────────────────────────────────

function generateTags(profile, stats) {
  const tags = [];
  const pos  = (profile.position || '').toLowerCase();
  const pd   = (profile.position_detail || '').toLowerCase();

  if (pos === 'forward')    tags.push('attacker');
  if (pos === 'midfielder') tags.push('midfielder');
  if (pos === 'defender')   tags.push('defender');
  if (pos === 'goalkeeper') tags.push('goalkeeper');
  if (pd  === 'gk')         tags.push('shot-stopper');
  if (pd  === 'cb')         tags.push('centre-back');
  if (['rb','lb'].includes(pd)) tags.push('fullback');
  if (pd  === 'cf')         tags.push('centre-forward');

  if (stats) {
    if ((stats.goals   ?? 0) >= 20)              tags.push('prolific-scorer');
    if ((stats.goals   ?? 0) >= 10 && stats.goals < 20) tags.push('goal-threat');
    if ((stats.assists ?? 0) >= 10)              tags.push('creator');
    if ((stats.clean_sheets ?? 0) >= 10)         tags.push('reliable-keeper');
    if ((stats.xG ?? 0) >= 15)                   tags.push('elite-finisher');
    if ((stats.xA ?? 0) >= 8)                    tags.push('chance-creator');
  }

  return [...new Set(tags)];
}

// ── Rating estimator ──────────────────────────────────────────────────────────

function estimateRatings(profile, stats) {
  const pos = (profile.position || '').toLowerCase();
  let base;

  if (pos === 'goalkeeper') {
    const apps   = stats?.appearances  ?? 0;
    const csRate = apps > 0 ? (stats?.clean_sheets ?? 0) / apps : 0;
    base = csRate >= 0.45 ? 88 : csRate >= 0.35 ? 84 : csRate >= 0.25 ? 80 : apps >= 10 ? 76 : 72;
  } else {
    const mins = stats?.minutes_played ?? 0;
    const g90  = mins > 0 ? ((stats?.goals ?? 0) + (stats?.assists ?? 0)) / (mins / 90) : 0;
    const apps = stats?.appearances ?? 0;
    base = (apps >= 30 && g90 >= 0.8) ? 88 : (apps >= 25 && g90 >= 0.5) ? 84
         : (apps >= 20 && g90 >= 0.3) ? 80 : apps >= 15 ? 76 : 72;
  }

  const r = { overall: Math.max(65, Math.min(99, base)) };

  if (pos === 'forward') {
    r.attack   = stats?.xG != null ? Math.min(99, Math.round(stats.xG * 1.8 + 55)) : Math.min(95, base + 4);
    r.defense  = 40;
    r.passing  = Math.max(60, base - 8);
    r.physical = profile.height_cm ? Math.min(95, Math.round(profile.height_cm / 2 + 5)) : 72;
    r.pace     = 80;
  } else if (pos === 'midfielder') {
    r.attack   = stats?.goals != null ? Math.min(90, Math.round(stats.goals * 1.5 + 52)) : Math.max(55, base - 6);
    r.defense  = Math.max(55, base - 10);
    r.passing  = base;
    r.physical = 74; r.pace = 76;
  } else if (pos === 'defender') {
    r.attack   = 44;
    r.defense  = Math.min(90, base + 4);
    r.passing  = Math.max(60, base - 6);
    r.physical = 80; r.pace = 72;
  } else if (pos === 'goalkeeper') {
    r.attack   = 18;
    r.defense  = stats?.saves != null ? Math.min(97, Math.round(stats.saves * 0.6 + 50)) : Math.min(92, base + 4);
    r.passing  = 68;
    r.physical = profile.height_cm ? Math.min(97, Math.round(profile.height_cm / 2 + 12)) : 84;
    r.pace     = 50;
  } else {
    r.attack = r.defense = r.passing = r.physical = r.pace = base;
  }

  return r;
}

// ── Source 3: API-Football (defensive & advanced stats) ───────────────────────

const API_FOOTBALL_BASE   = 'https://v3.football.api-sports.io';
const API_FOOTBALL_SEASON = 2025;  // 2025/26 season → year 2025
const PL_LEAGUE_ID        = 39;    // Premier League
const AF_DELAY_MS         = 6200;  // stay under 10 req/min on free tier

async function afFetch(apiKey, path) {
  const res = await fetch(`${API_FOOTBALL_BASE}${path}`, {
    headers: { 'x-apisports-key': apiKey },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${path}`);
  const json = await res.json();
  if (json.errors && Object.keys(json.errors).length)
    throw new Error(JSON.stringify(json.errors));
  return json;
}

async function fetchAllAPIFootballPlayers(apiKey) {
  const first = await afFetch(apiKey, `/players?league=${PL_LEAGUE_ID}&season=${API_FOOTBALL_SEASON}&page=1`);
  const totalPages = first.paging?.total ?? 1;
  console.log(`  Page 1/${totalPages}…`);
  const all = [...first.response];

  for (let page = 2; page <= totalPages; page++) {
    await new Promise(r => setTimeout(r, AF_DELAY_MS));
    process.stdout.write(`  Page ${page}/${totalPages}…\r`);
    const data = await afFetch(apiKey, `/players?league=${PL_LEAGUE_ID}&season=${API_FOOTBALL_SEASON}&page=${page}`);
    all.push(...data.response);
  }
  console.log(`\n  ${all.length} entries retrieved`);
  return all;
}

function mergeAPIFootball(doc, entry) {
  const s = entry.statistics?.[0];
  if (!s) return;

  // Defensive & passing → stats
  if (s.tackles?.total         != null) doc.stats.tackles          = s.tackles.total;
  if (s.tackles?.interceptions != null) doc.stats.interceptions    = s.tackles.interceptions;
  if (s.tackles?.blocks        != null) doc.stats.blocks           = s.tackles.blocks;
  if (s.passes?.key            != null) doc.stats.key_passes       = s.passes.key;
  if (s.passes?.accuracy       != null) doc.stats.pass_accuracy_pct = s.passes.accuracy;

  // Advanced stats
  if (!doc.advanced_stats) doc.advanced_stats = {};
  if (s.shots?.total   != null) doc.advanced_stats.shots           = s.shots.total;
  if (s.shots?.on      != null) doc.advanced_stats.shots_on_target = s.shots.on;
  if (s.shots?.total > 0 && s.shots?.on != null)
    doc.advanced_stats.shot_accuracy_pct = Math.round((s.shots.on / s.shots.total) * 100);
  if (s.dribbles?.success  != null) doc.advanced_stats.dribbles_completed = s.dribbles.success;
  if (s.dribbles?.attempts != null) doc.advanced_stats.dribbles_attempted = s.dribbles.attempts;
  // API-Football returns total duels (ground + aerial combined)
  if (s.duels?.total != null) doc.advanced_stats.duels_total = s.duels.total;
  if (s.duels?.won   != null) doc.advanced_stats.duels_won   = s.duels.won;

  // Photo URL (API-Football provides higher-res photos)
  if (!doc.photo_url && entry.player?.photo) doc.photo_url = entry.player.photo;

  if (!doc.data_sources) doc.data_sources = [];
  if (!doc.data_sources.includes('api-football')) doc.data_sources.push('api-football');
}

// ── Orchestrator ──────────────────────────────────────────────────────────────

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB\n');

  const playerMap = new Map(); // normalizeName → PlayerDoc

  // ── 1. FPL current season (2024/25) ─────────────────────────────────────────
  console.log('[Season 1/4] 2024/25 — FPL API');
  let fplData;
  try {
    fplData = await fetchFPL();
  } catch (err) {
    console.error('FATAL: FPL fetch failed —', err.message);
    await mongoose.disconnect();
    process.exit(1);
  }

  const fplTeamsMap = new Map(fplData.teams.map(t => [t.id, t]));
  const qualified   = fplData.elements.filter(el => el.minutes >= FPL_MIN_MINUTES);

  for (const el of qualified) {
    const doc = buildFPLPlayer(el, fplTeamsMap, ELEMENT_TYPES, SEASON_CURRENT);
    doc.season_history = [statsSnapshot(doc.stats)];
    playerMap.set(normalizeName(doc.name), doc);
  }
  console.log(`  ${qualified.length} players\n`);

  // ── 2. Historical seasons from vaastav ────────────────────────────────────────
  for (const { label, path } of HISTORICAL_SEASONS) {
    console.log(`[Season] ${label} — Vaastav CSV`);
    try {
      const { players, teamsMap } = await fetchVaastavSeason(label, path);
      let merged = 0, added = 0;

      for (const row of players) {
        const el = csvRowToElement(row);
        if (el.minutes < FPL_MIN_MINUTES) continue;

        const doc      = buildFPLPlayer(el, teamsMap, ELEMENT_TYPES, label);
        const key      = normalizeName(doc.name);
        const snapshot = statsSnapshot(doc.stats);

        if (playerMap.has(key)) {
          playerMap.get(key).season_history.push(snapshot);
          merged++;
        } else {
          // Player not in current season — still include them so they're searchable
          doc.season_history = [snapshot];
          playerMap.set(key, doc);
          added++;
        }
      }
      console.log(`  ${merged} enriched, ${added} historical-only players added from ${label}\n`);
    } catch (err) {
      console.warn(`  Skipped — ${err.message}\n`);
    }
  }

  // ── 3. API-Football enrichment (defensive & advanced stats) ─────────────────
  const afKey = process.env.API_FOOTBALL_KEY;
  if (afKey) {
    console.log('[Enrichment] API-Football — defensive & advanced stats');
    try {
      const afPlayers = await fetchAllAPIFootballPlayers(afKey);
      let enriched = 0;
      for (const entry of afPlayers) {
        const fullName = `${entry.player.firstname} ${entry.player.lastname}`.trim();
        const key = normalizeName(fullName);
        if (playerMap.has(key)) {
          mergeAPIFootball(playerMap.get(key), entry);
          enriched++;
        }
      }
      console.log(`  ${enriched} players enriched with API-Football stats\n`);
    } catch (err) {
      console.warn(`  Skipped API-Football enrichment — ${err.message}\n`);
    }
  } else {
    console.log('[Enrichment] API_FOOTBALL_KEY not set — skipping defensive stats\n');
  }

  // ── 4. Sort season_history newest → oldest, compute career totals ────────────
  console.log('Computing career stats and generating tags/ratings…');
  const players = Array.from(playerMap.values());

  for (const p of players) {
    // Newest first
    p.season_history.sort((a, b) => b.season.localeCompare(a.season));

    // Career totals across all seasons
    p.career = {
      seasons:     p.season_history.length,
      goals:       p.season_history.reduce((s, h) => s + (h.goals   ?? 0), 0),
      assists:     p.season_history.reduce((s, h) => s + (h.assists  ?? 0), 0),
      appearances: p.season_history.reduce((s, h) => s + (h.appearances ?? 0), 0),
      minutes:     p.season_history.reduce((s, h) => s + (h.minutes_played ?? 0), 0),
      clean_sheets:p.season_history.reduce((s, h) => s + (h.clean_sheets  ?? 0), 0),
    };

    p.tags    = generateTags(p, p.stats);
    p.ratings = estimateRatings(p, p.stats);
    if (!p.data_sources) p.data_sources = [];
    if (!p.data_sources.includes('fpl')) p.data_sources.unshift('fpl');
  }

  // ── 5. Write to MongoDB ───────────────────────────────────────────────────────
  console.log('\nWriting to MongoDB…');
  await Player.deleteMany({});

  try {
    await Player.insertMany(players, { ordered: false });
  } catch (err) {
    if (err.code !== 11000) {
      console.error('FATAL: insertMany failed —', err.message);
      await mongoose.disconnect();
      process.exit(1);
    }
    console.warn(`  Warning: ${err.writeErrors?.length ?? 0} duplicate slug(s) skipped`);
  }

  // ── 6. Summary ────────────────────────────────────────────────────────────────
  const total        = await Player.countDocuments();
  const multiSeason  = await Player.countDocuments({ 'season_history.1': { $exists: true } });
  const withXG       = await Player.countDocuments({ 'stats.xG': { $exists: true } });
  const bySeason     = await Player.aggregate([
    { $unwind: '$season_history' },
    { $group:  { _id: '$season_history.season', count: { $sum: 1 } } },
    { $sort:   { _id: -1 } },
  ]);

  console.log(`\n${'─'.repeat(50)}`);
  const withDefStats = await Player.countDocuments({ 'stats.tackles': { $exists: true } });

  console.log(`Seeded ${total} players total`);
  console.log(`  → Multi-season players:     ${multiSeason}`);
  console.log(`  → With xG data:             ${withXG}`);
  console.log(`  → With defensive stats:     ${withDefStats}`);
  console.log('\nBreakdown by season:');
  for (const { _id, count } of bySeason) {
    console.log(`  ${_id.padEnd(12)} ${count} players`);
  }
  console.log('─'.repeat(50));

  await mongoose.disconnect();
  console.log('\nDone.');
}

run().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
