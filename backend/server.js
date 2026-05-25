require('dotenv').config();
const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const mongoose  = require('mongoose');
const connectDB = require('./db');

const app  = express();
const PORT = process.env.PORT || 5000;

connectDB();

app.use(cors());
app.use(express.json());

app.use('/api/players', require('./routes/players'));
app.use('/api/stats',   require('./routes/stats'));
app.use('/api/updates', require('./routes/updates'));

app.get('/api/health', async (_req, res) => {
  const db     = mongoose.connection.db;
  const state  = mongoose.connection.readyState; // 0=disconnected 1=connected 2=connecting 3=disconnecting
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  if (state !== 1) return res.status(503).json({ status: states[state] });

  const [collections, playerCount] = await Promise.all([
    db.listCollections().toArray(),
    db.collection('players').countDocuments(),
  ]);

  res.json({
    status:      'ok',
    db:          db.databaseName,
    host:        mongoose.connection.host,
    collections: collections.map(c => c.name),
    players:     playerCount,
    ts:          new Date(),
  });
});

const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

app.get('/compare',      (_req, res) => res.sendFile(path.join(frontendPath, 'compare.html')));
app.get('/analytics',    (_req, res) => res.sendFile(path.join(frontendPath, 'analytics.html')));
app.get('/player/:slug', (_req, res) => res.sendFile(path.join(frontendPath, 'player.html')));
app.get('/add-player',   (_req, res) => res.sendFile(path.join(frontendPath, 'add-player.html')));
app.get('/',             (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
