const mongoose = require('mongoose');


const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, index: true },
    slug: { type: String, unique: true, index: true },

    age: Number,
    nationality: { type: String, index: true },
    position: { type: String, index: true },     
    position_detail: String,                    
    club: { type: String, index: true },
    league: { type: String, index: true },
    market_value_m: Number,                       
    photo_url: String,
    jersey_number: Number,
    height_cm: Number,
    foot: String, 

    stats: {
      season: String,
      appearances: Number,
      goals: Number,
      assists: Number,
      minutes_played: Number,
      yellow_cards: Number,
      red_cards: Number,
      pass_accuracy_pct: Number,
      key_passes: Number,
      tackles: Number,
      interceptions: Number,
      clearances: Number,
      blocks: Number,
      saves: Number,
      clean_sheets: Number,
      goals_conceded: Number,
    },

    // ─── Advanced Stats (from understat-like source) ───────────────
    // Only present if advanced event data is available for this player
    advanced_stats: {
      xG: Number,           // expected goals
      xA: Number,           // expected assists
      xGBuildup: Number,    // xG from buildup play
      xGChain: Number,      // xG from chains player was involved in
      npxG: Number,         // non-penalty xG
      shots: Number,
      shots_on_target: Number,
      shot_accuracy_pct: Number,
      dribbles_completed: Number,
      dribbles_attempted: Number,
      progressive_carries: Number,
      progressive_passes: Number,
      pressures: Number,
      pressure_success_pct: Number,
      aerial_duels_won: Number,
      aerial_duels_total: Number,
    },

    // ─── Derived / Computed Ratings ───────────────────────────────
    ratings: {
      overall: Number,      // 0–100
      attack: Number,
      defense: Number,
      passing: Number,
      physical: Number,
      pace: Number,
    },

    tags: [{ type: String }],

    season_history: [{
      season:         String,
      appearances:    Number,
      goals:          Number,
      assists:        Number,
      minutes_played: Number,
      yellow_cards:   Number,
      red_cards:      Number,
      saves:          Number,
      clean_sheets:   Number,
      goals_conceded: Number,
      bonus:          Number,
      xG:             Number,
      xA:             Number,
    }],

    career: {
      seasons:      Number,
      goals:        Number,
      assists:      Number,
      appearances:  Number,
      minutes:      Number,
      clean_sheets: Number,
    },

    data_sources: [String],
  },
  {
    timestamps: true,
    strict: false,
  }
);

playerSchema.index({ name: 'text', club: 'text', nationality: 'text' });

playerSchema.index({ position: 1, league: 1 });
playerSchema.index({ league: 1, 'stats.goals': -1 });
playerSchema.index({ tags: 1 });

const Player = mongoose.model('Player', playerSchema);
module.exports = Player;
