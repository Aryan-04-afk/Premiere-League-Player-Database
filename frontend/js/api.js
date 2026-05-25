/**
 * api.js — Thin wrapper around the backend REST API
 * All functions return plain JS objects (parsed JSON).
 */

const API_BASE = '/api';

const api = {
  /** GET /api/players — paginated + filtered list */
  async getPlayers(params = {}) {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
    ).toString();
    const res = await fetch(`${API_BASE}/players${qs ? '?' + qs : ''}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/players/search?q= */
  async searchPlayers(q, limit = 8) {
    if (!q || q.trim().length < 1) return [];
    const res = await fetch(`${API_BASE}/players/search?q=${encodeURIComponent(q)}&limit=${limit}`);
    if (!res.ok) return [];
    return res.json();
  },

  /** GET /api/players/filters/meta */
  async getFilterMeta() {
    const res = await fetch(`${API_BASE}/players/filters/meta`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/players/suggestions */
  async getSuggestions(params = {}) {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
    ).toString();
    const res = await fetch(`${API_BASE}/players/suggestions${qs ? '?' + qs : ''}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/players/:slug */
  async getPlayer(slug) {
    const res = await fetch(`${API_BASE}/players/${slug}`);
    if (!res.ok) throw new Error('Player not found');
    return res.json();
  },

  /** GET /api/players/compare?a=slug&b=slug&seasonA=&seasonB= */
  async comparePlayers(slugA, slugB, seasonA = '', seasonB = '') {
    const params = new URLSearchParams({ a: slugA, b: slugB });
    if (seasonA) params.set('seasonA', seasonA);
    if (seasonB) params.set('seasonB', seasonB);
    const res = await fetch(`${API_BASE}/players/compare?${params}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/stats/dashboard — $facet overview */
  async getDashboard() {
    const res = await fetch(`${API_BASE}/stats/dashboard`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/stats/leaderboard — $group aggregation, optional season filter */
  async getLeaderboard(metric = 'goals', group = 'player', limit = 10, season = '') {
    const params = new URLSearchParams({ metric, group, limit });
    if (season) params.set('season', season);
    const res = await fetch(`${API_BASE}/stats/leaderboard?${params}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** GET /api/stats/distribution — $bucket, optional season filter */
  async getDistribution(metric = 'rating', season = '') {
    const params = new URLSearchParams({ metric });
    if (season) params.set('season', season);
    const res = await fetch(`${API_BASE}/stats/distribution?${params}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
};
