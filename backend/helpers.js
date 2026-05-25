const slugify = (name) =>
  name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function estimateRatings(position, stats) {
  const pos = (position || '').toLowerCase();
  let base;
  if (pos === 'goalkeeper') {
    const apps   = stats.appearances || 0;
    const csRate = apps > 0 ? (stats.clean_sheets || 0) / apps : 0;
    base = csRate >= 0.45 ? 88 : csRate >= 0.35 ? 84 : csRate >= 0.25 ? 80 : apps >= 10 ? 76 : 72;
  } else {
    const mins = stats.minutes_played || 0;
    const g90  = mins > 0 ? ((stats.goals || 0) + (stats.assists || 0)) / (mins / 90) : 0;
    const apps = stats.appearances || 0;
    base = (apps >= 30 && g90 >= 0.8) ? 88 : (apps >= 25 && g90 >= 0.5) ? 84
         : (apps >= 20 && g90 >= 0.3) ? 80 :  apps >= 15 ? 76 : 72;
  }
  const r = { overall: Math.max(65, Math.min(99, base)) };
  if (pos === 'forward') {
    r.attack = Math.min(95, base + 4); r.defense = 40;
    r.passing = Math.max(60, base - 8); r.physical = 72; r.pace = 80;
  } else if (pos === 'midfielder') {
    r.attack = Math.max(55, base - 6); r.defense = Math.max(55, base - 10);
    r.passing = base; r.physical = 74; r.pace = 76;
  } else if (pos === 'defender') {
    r.attack = 44; r.defense = Math.min(90, base + 4);
    r.passing = Math.max(60, base - 6); r.physical = 80; r.pace = 72;
  } else {
    r.attack = 18; r.defense = Math.min(92, base + 4);
    r.passing = 68; r.physical = 84; r.pace = 50;
  }
  return r;
}

function generateTags(position, stats) {
  const tags = [];
  const pos  = (position || '').toLowerCase();
  if (pos === 'forward')    tags.push('attacker');
  if (pos === 'midfielder') tags.push('midfielder');
  if (pos === 'defender')   tags.push('defender');
  if (pos === 'goalkeeper') tags.push('goalkeeper', 'shot-stopper');
  if ((stats.goals        || 0) >= 20) tags.push('prolific-scorer');
  else if ((stats.goals   || 0) >= 10) tags.push('goal-threat');
  if ((stats.assists      || 0) >= 10) tags.push('creator');
  if ((stats.clean_sheets || 0) >= 10) tags.push('reliable-keeper');
  return [...new Set(tags)];
}

module.exports = { slugify, estimateRatings, generateTags };
 