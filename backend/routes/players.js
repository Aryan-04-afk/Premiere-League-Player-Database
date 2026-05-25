const express = require('express');
const router  = express.Router();
const db      = require('../database');

const slugify = (name) =>
  name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

router.post('/', async (req, res) => {
  try {
    const { name, position } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required.' });
    if (!position)             return res.status(400).json({ error: 'Position is required.' });

    const existing = await db.findBySlug(slugify(name.trim()));
    if (existing) return res.status(409).json({ error: 'A player with this name already exists.' });

    const player = await db.createPlayer(req.body);
    res.status(201).json(player);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'A player with this name already exists.' });
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const {
      page = 1, limit = 20,
      position, league, club, nationality, tag,
      sort = 'ratings.overall', order = 'desc',
    } = req.query;

    const filter = {};
    if (position)    filter.position    = { $regex: new RegExp(position, 'i') };
    if (league)      filter.league      = { $regex: new RegExp(league, 'i') };
    if (club)        filter.club        = { $regex: new RegExp(club, 'i') };
    if (nationality) filter.nationality = { $regex: new RegExp(nationality, 'i') };
    if (tag)         filter.tags        = tag;

    const sortObj = { [sort]: order === 'asc' ? 1 : -1 };
    const skip    = (Number(page) - 1) * Number(limit);

    const { players, total } = await db.getPlayers({ filter, sortObj, skip, limit: Number(limit) });

    res.json({
      players,
      pagination: {
        total,
        page:  Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/search', async (req, res) => {
  try {
    const { q, limit = 10 } = req.query;
    if (!q || q.trim().length < 1) return res.json([]);
    res.json(await db.searchPlayers(q, Number(limit)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/filters/meta', async (req, res) => {
  try {
    res.json(await db.getFilterMeta());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/suggestions', async (req, res) => {
  try {
    const { position, exclude, limit = 6 } = req.query;
    const filter = {};
    if (position) filter.position = { $regex: new RegExp(position, 'i') };
    if (exclude)  filter._id     = { $nin: exclude.split(',') };
    res.json(await db.getSuggestions({ filter, limit: Number(limit) }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/players/compare ─────────────────────────────────────────────────
router.get('/compare', async (req, res) => {
  try {
    const { a, b, seasonA, seasonB } = req.query;
    if (!a || !b) return res.status(400).json({ error: 'Provide ?a=slug&b=slug' });

    const [playerA, playerB] = await db.getPlayersBySlug(a, b);
    if (!playerA || !playerB)
      return res.status(404).json({ error: 'One or both players not found' });

    const statsA = seasonA
      ? playerA.season_history?.find(h => h.season === seasonA) ?? playerA.stats
      : playerA.stats;
    const statsB = seasonB
      ? playerB.season_history?.find(h => h.season === seasonB) ?? playerB.stats
      : playerB.stats;

    const enrichedA = { ...playerA, stats: statsA, selectedSeason: seasonA || null };
    const enrichedB = { ...playerB, stats: statsB, selectedSeason: seasonB || null };

    res.json({
      playerA:  enrichedA,
      playerB:  enrichedB,
      metrics:  buildComparisonMetrics(enrichedA, enrichedB, playerA.position),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const player = await db.getPlayerBySlug(slug);
    if (!player) return res.status(404).json({ : 'Player not found' });

    const [rankDoc, positionTotal, teammates] = await Promise.all([
      db.getPlayerRank(player.position, slug),
      db.countByPosition(player.position),
      db.getTeammates(slug),
    ]);

    const rank       = rankDoc?.positionRank ?? null;
    const percentile = (rank && positionTotal)
      ? Math.round((1 - (rank - 1) / positionTotal) * 100)
      : null;

    res.json({
      ...player,
      rank: { position: rank, positionTotal, percentile, label: player.position },
      teammates,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Pure helper — no DB ──────────────────────────────────────────────────────
function buildComparisonMetrics(a, b, position = '') {
  const metrics = [];
  const pos = (position || a.position || '').toLowerCase();

  const add = (label, aVal, bVal, unit = '') => {
    if (aVal != null || bVal != null)
      metrics.push({ label, a: aVal ?? null, b: bVal ?? null, unit });
  };

  const xGA = a.stats?.xG ?? a.advanced_stats?.xG;
  const xGB = b.stats?.xG ?? b.advanced_stats?.xG;
  const xAA = a.stats?.xA ?? a.advanced_stats?.xA;
  const xAB = b.stats?.xA ?? b.advanced_stats?.xA;

  add('Overall Rating', a.ratings?.overall,  b.ratings?.overall);
  add('Attack',         a.ratings?.attack,   b.ratings?.attack);
  add('Defense',        a.ratings?.defense,  b.ratings?.defense);
  add('Passing',        a.ratings?.passing,  b.ratings?.passing);
  add('Pace',           a.ratings?.pace,     b.ratings?.pace);
  add('Physical',       a.ratings?.physical, b.ratings?.physical);

  add('Appearances',    a.stats?.appearances,    b.stats?.appearances);
  add('Minutes Played', a.stats?.minutes_played, b.stats?.minutes_played, 'min');

  if (pos === 'goalkeeper') {
    add('Saves',         a.stats?.saves,          b.stats?.saves);
    add('Clean Sheets',  a.stats?.clean_sheets,   b.stats?.clean_sheets);
    add('Goals Conceded',a.stats?.goals_conceded, b.stats?.goals_conceded);
    add('Bonus Points',  a.stats?.bonus,          b.stats?.bonus);
  } else if (pos === 'defender') {
    add('Goals',         a.stats?.goals,          b.stats?.goals);
    add('Assists',       a.stats?.assists,         b.stats?.assists);
    add('Clean Sheets',  a.stats?.clean_sheets,   b.stats?.clean_sheets);
    add('Goals Conceded',a.stats?.goals_conceded, b.stats?.goals_conceded);
    add('xG',            xGA, xGB);
    add('xA',            xAA, xAB);
    add('Bonus Points',  a.stats?.bonus,          b.stats?.bonus);
  } else if (pos === 'midfielder') {
    add('Goals',         a.stats?.goals,    b.stats?.goals);
    add('Assists',       a.stats?.assists,   b.stats?.assists);
    add('xG',            xGA, xGB);
    add('xA',            xAA, xAB);
    add('Clean Sheets',  a.stats?.clean_sheets, b.stats?.clean_sheets);
    add('Bonus Points',  a.stats?.bonus,    b.stats?.bonus);
  } else if (pos === 'forward') {
    add('Goals',         a.stats?.goals,    b.stats?.goals);
    add('Assists',       a.stats?.assists,   b.stats?.assists);
    add('xG',            xGA, xGB);
    add('xA',            xAA, xAB);
    add('Clean Sheets',  a.stats?.clean_sheets, b.stats?.clean_sheets);
    add('Bonus Points',  a.stats?.bonus,    b.stats?.bonus);
  } else {
    add('Goals',         a.stats?.goals,    b.stats?.goals);
    add('Assists',       a.stats?.assists,   b.stats?.assists);
    add('xG',            xGA, xGB);
    add('xA',            xAA, xAB);
  }

  add('Yellow Cards', a.stats?.yellow_cards, b.stats?.yellow_cards);
  add('Red Cards',    a.stats?.red_cards,    b.stats?.red_cards);

  return metrics;
}

module.exports = router;
error