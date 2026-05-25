const express = require('express');
const router  = require('express').Router();
const db      = require('../database');

router.get('/poll', async (req, res) => {
  try {
    res.json(await db.pollUpdates());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
