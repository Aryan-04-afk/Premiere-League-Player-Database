const express = require('express');
const router  = express.Router();
const db      = require('../database');

router.get('/dashboard', async (req, res) => {
  try {
    const result = await db.getDashboard();
    const s = result.totals[0] || {};
    res.json({
      total:        s.count        ?? 0,
      avgRating:    s.avgRating    ? +s.avgRating.toFixed(1) : null,
      totalGoals:   s.totalGoals   ?? 0,
      totalAssists: s.totalAssists ?? 0,
      bySeason:     result.bySeason,
      byPosition:   result.byPosition,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/leaderboard', async (req, res) => {
  try {
    const { metric = 'goals', group = 'player', season, limit = 10 } = req.query;

    if (!['player', 'club', 'position', 'nationality'].includes(group))
      return res.status(400).json({ error: 'Invalid group' });

    const data = await db.getLeaderboard({ metric, group, season, limit });
    if (data === null) return res.status(400).json({ error: 'Invalid metric' });

    res.json({ metric, group, season: season || null, data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/distribution', async (req, res) => {
  try {
    const { metric = 'rating', season } = req.query;
    const result = await db.getDistribution({ metric, season });
    if (result === null)
      return res.status(400).json({ error: 'Invalid metric. Use: rating, goals, xG' });

    res.json({ metric, season: season || null, buckets: result.buckets });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
