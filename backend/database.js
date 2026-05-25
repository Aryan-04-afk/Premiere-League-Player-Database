const mongoose = require('mongoose');

const players = () => mongoose.connection.db.collection('players');

const { slugify, estimateRatings, generateTags } = require('./helpers');



//Explore page


async function getFilterMeta() {
  const [positions, leagues, clubs, nationalities] = await Promise.all([
    players().distinct('position'),
    players().distinct('league'),
    players().distinct('club'),
    players().distinct('nationality'),
  ]);
  return { positions, leagues, clubs, nationalities };
}

// find + countDocuments in parallel → paginated list
async function getPlayers({ filter, sortObj, skip, limit }) {
  const [docs, total] = await Promise.all([
    players().find(filter).sort(sortObj).skip(skip).limit(limit).toArray(),
    players().countDocuments(filter),
  ]);
  return { players: docs, total };
}

// $text search ranked by score; regex fallback if no hits
async function searchPlayers(q, limit) {
  const docs = await players()
    .find({ $text: { $search: q } }, { projection: { score: { $meta: 'textScore' } } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(limit)
    .toArray();

  if (docs.length === 0)
    return players().find({ name: { $regex: new RegExp(q, 'i') } }).limit(limit).toArray();

  return docs;
}

// sort by rating (xG, goals etc)
async function getSuggestions({ filter, limit }) {
  const docs = await players()
    .find(filter)
    .sort({ 'ratings.overall': -1, 'advanced_stats.xG': -1, 'stats.goals': -1 })
    .limit(limit)
    .toArray();

  return docs.map((p) => ({
    ...p,
    suggestion_basis: p.advanced_stats?.xG != null ? 'advanced'
                    : p.stats?.goals        != null ? 'basic'
                    : 'profile',
  }));
}

//player profile

async function getPlayerBySlug(slug) {
  return players().findOne({ slug });
}

// $rank within position group via $setWindowFields
async function getPlayerRank(position, slug) {
  const [rankDoc] = await players().aggregate([
    { $match: { position } },
    { $setWindowFields: { partitionBy: '$position', sortBy: { 'ratings.overall': -1 }, output: { positionRank: { $rank: {} } } } },
    { $match:   { slug } },
    { $project: { positionRank: 1, _id: 0 } },
  ]).toArray();
  return rankDoc;
}

async function countByPosition(position) {
  return players().countDocuments({ position });
}

// $lookup self-join on club to find teammates
async function getTeammates(slug) {
  const [doc] = await players().aggregate([
    { $match: { slug } },
    {
      $lookup: {
        from: 'players',
        let:  { clubName: '$club', ownSlug: '$slug' },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ['$club', '$$clubName'] }, { $ne: ['$slug', '$$ownSlug'] }] } } },
          { $sort:    { 'ratings.overall': -1 } },
          { $limit:   4 },
          { $project: { name: 1, position: 1, slug: 1, 'ratings.overall': 1, _id: 0 } },
        ],
        as: 'teammates',
      },
    },
    { $project: { teammates: 1, _id: 0 } },
  ]).toArray();
  return doc?.teammates ?? [];
}
//compare
async function getPlayersBySlug(slugA, slugB) {
  return Promise.all([
    players().findOne({ slug: slugA }),
    players().findOne({ slug: slugB }),
  ]);
}
//Analytics page

// $facet: totals · bySeason ($unwind) · byPosition — one round-trip
async function getDashboard() {
  const [result] = await players().aggregate([
    {
      $facet: {
        totals: [
          { $group: { _id: null, count: { $sum: 1 }, avgRating: { $avg: '$ratings.overall' }, totalGoals: { $sum: '$stats.goals' }, totalAssists: { $sum: '$stats.assists' } } },
        ],
        bySeason: [
          { $unwind: '$season_history' },
          { $group: { _id: '$season_history.season', playerCount: { $sum: 1 }, totalGoals: { $sum: '$season_history.goals' }, totalAssists: { $sum: '$season_history.assists' }, avgGoals: { $avg: '$season_history.goals' } } },
          { $sort: { _id: -1 } },
        ],
        byPosition: [
          { $group: { _id: '$position', count: { $sum: 1 }, avgRating: { $avg: '$ratings.overall' }, avgGoals: { $avg: '$stats.goals' } } },
          { $sort: { count: -1 } },
        ],
      },
    },
  ]).toArray();
  return result;
}

// dynamic pipeline: $unwind+$match prefix when season set; $group stage when grouped by club/position/nationality
async function getLeaderboard({ metric, group, season, limit }) {
  const fieldPath = (season ? {
    goals: 'season_history.goals', assists: 'season_history.assists',
    xG:    'season_history.xG',   xA:      'season_history.xA',
    saves: 'season_history.saves', rating:  'ratings.overall',
    clean_sheets: 'season_history.clean_sheets',
  } : {
    goals: 'stats.goals',   assists: 'stats.assists',
    xG:    'advanced_stats.xG', xA: 'advanced_stats.xA',
    tackles: 'stats.tackles',  saves:  'stats.saves',
    rating:  'ratings.overall', clean_sheets: 'stats.clean_sheets',
  })[metric];
  if (!fieldPath) return null;

  return players().aggregate([
    ...(season ? [{ $unwind: '$season_history' }, { $match: { 'season_history.season': season } }] : []),
    ...(group === 'player' ? [
      { $match:   { [fieldPath]: { $exists: true, $ne: null } } },
      { $sort:    { [fieldPath]: -1 } },
      { $limit:   Number(limit) },
      { $project: { name: 1, club: 1, position: 1, slug: 1, 'ratings.overall': 1, value: `$${fieldPath}`, _id: 0 } },
    ] : [
      { $match: { [fieldPath]: { $exists: true, $ne: null, $gt: 0 }, [group]: { $exists: true, $ne: null } } },
      { $sort:  { [fieldPath]: -1 } },
      { $group: { _id: `$${group}`, total: { $sum: `$${fieldPath}` }, avg: { $avg: `$${fieldPath}` }, max: { $max: `$${fieldPath}` }, playerCount: { $sum: 1 }, topPlayer: { $first: { name: '$name', slug: '$slug', value: `$${fieldPath}` } } } },
      { $sort:  { total: -1 } },
      { $limit: Number(limit) },
      { $project: { group: '$_id', total: { $round: ['$total', 1] }, avg: { $round: ['$avg', 1] }, max: 1, playerCount: 1, topPlayer: 1, _id: 0 } },
    ]),
  ]).toArray();
}

// $bucket histogram; $unwind+$match prefix when season set
async function getDistribution({ metric, season }) {
  const cfg = {
    rating: { field: '$ratings.overall',    boundaries: [60,65,70,75,80,85,90,96], labels: ['60–64','65–69','70–74','75–79','80–84','85–89','90–95'] },
    goals:  { field: '$stats.goals',    histField: '$season_history.goals', boundaries: [0,5,10,15,20,25,30,40],  labels: ['0–4','5–9','10–14','15–19','20–24','25–29','30–39'] },
    xG:     { field: '$advanced_stats.xG', histField: '$season_history.xG', boundaries: [0,2,4,6,8,10,15,20],   labels: ['0–2','2–4','4–6','6–8','8–10','10–15','15+'] },
  }[metric];
  if (!cfg) return null;

  const useHistory = !!season && metric !== 'rating';
  const f = useHistory ? cfg.histField : cfg.field;

  const buckets = await players().aggregate([
    ...(useHistory ? [{ $unwind: '$season_history' }, { $match: { 'season_history.season': season } }] : []),
    { $match: { [f.slice(1)]: { $exists: true, $ne: null } } },
    { $bucket: { groupBy: f, boundaries: cfg.boundaries, default: 'Other', output: { count: { $sum: 1 }, avgRating: { $avg: '$ratings.overall' } } } },
  ]).toArray();

  return {
    buckets: buckets
      .filter(b => b._id !== 'Other')
      .map((b, i) => ({ label: cfg.labels[i] ?? String(b._id), count: b.count, avgRating: b.avgRating ? +b.avgRating.toFixed(1) : null })),
    labels: cfg.labels,
  };
}

//Add player

async function findBySlug(slug) {
  return players().findOne({ slug });
}

async function createPlayer(fields) {
  const {
    name, position, club, nationality, league = 'Premier League',
    age, height_cm, foot, jersey_number,
    appearances, minutes_played, goals, assists,
    yellow_cards, red_cards, saves, clean_sheets, goals_conceded,
    tackles, interceptions, clearances, blocks,
    key_passes, pass_accuracy_pct,
  } = fields;

  const num  = (v) => (v !== undefined && v !== '' ? +v : undefined);
  const slug = slugify(name.trim());

  const stats = { season: '2024/25' };
  if (num(appearances)       != null) stats.appearances        = num(appearances);
  if (num(minutes_played)    != null) stats.minutes_played     = num(minutes_played);
  if (num(goals)             != null) stats.goals              = num(goals);
  if (num(assists)           != null) stats.assists            = num(assists);
  if (num(yellow_cards)      != null) stats.yellow_cards       = num(yellow_cards);
  if (num(red_cards)         != null) stats.red_cards          = num(red_cards);
  if (num(saves)             != null) stats.saves              = num(saves);
  if (num(clean_sheets)      != null) stats.clean_sheets       = num(clean_sheets);
  if (num(goals_conceded)    != null) stats.goals_conceded     = num(goals_conceded);
  if (num(tackles)           != null) stats.tackles            = num(tackles);
  if (num(interceptions)     != null) stats.interceptions      = num(interceptions);
  if (num(clearances)        != null) stats.clearances         = num(clearances);
  if (num(blocks)            != null) stats.blocks             = num(blocks);
  if (num(key_passes)        != null) stats.key_passes         = num(key_passes);
  if (num(pass_accuracy_pct) != null) stats.pass_accuracy_pct = num(pass_accuracy_pct);

  const ratings = estimateRatings(position, stats);
  const tags    = generateTags(position, stats);

  const doc = {
    name: name.trim(), slug, position,
    club:          club        || undefined,
    nationality:   nationality || undefined,
    league,
    age:           num(age),
    height_cm:     num(height_cm),
    foot:          foot        || undefined,
    jersey_number: num(jersey_number),
    stats, ratings, tags,
    season_history: [{ ...stats }],
    career: {
      seasons:      1,
      goals:        stats.goals          || 0,
      assists:      stats.assists        || 0,
      appearances:  stats.appearances    || 0,
      minutes:      stats.minutes_played || 0,
      clean_sheets: stats.clean_sheets   || 0,
    },
    data_sources: ['manual'],
    createdAt:    new Date(),
  };
//insert query
  const result = await players().insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

//watcher

async function pollUpdates() {
  const [count, latest] = await Promise.all([
    players().countDocuments(),
    players().findOne({}, { sort: { createdAt: -1 }, projection: { name: 1, club: 1, position: 1, slug: 1, createdAt: 1 } }),
  ]);
  return { count, latest, ts: new Date() };
}

module.exports = {
  getFilterMeta, getPlayers, searchPlayers, getSuggestions,
  getPlayerBySlug, getPlayerRank, countByPosition, getTeammates,
  getPlayersBySlug,
  getDashboard, getLeaderboard, getDistribution,
  findBySlug, createPlayer,
  pollUpdates,
};
