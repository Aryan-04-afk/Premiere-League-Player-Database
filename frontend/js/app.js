/**
 * app.js — Application bootstrap and main controller
 */

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  page:     1,
  limit:    12,
  filters:  { position: '', club: '', sort: 'ratings.overall' },
  total:    0,
  pages:    0,
};

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await loadFilterMeta();
  await loadPlayers();
  await loadSuggestions();
  bindFilters();
  initHeroSearch();
});

// ─── Filter meta ──────────────────────────────────────────────────────────────
async function loadFilterMeta() {
  try {
    const meta = await api.getFilterMeta();
    populateSelect('filter-position', meta.positions, 'All Positions');
    populateSelect('filter-club',     meta.clubs,     'All Clubs');
  } catch (err) {
    console.warn('Could not load filter meta:', err);
  }
}

function populateSelect(id, values, placeholder) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = `<option value="">${placeholder}</option>` +
    values.filter(Boolean).sort().map((v) => `<option value="${v}">${v}</option>`).join('');
}

// ─── Players grid ─────────────────────────────────────────────────────────────
async function loadPlayers(page = 1) {
  state.page = page;
  const grid = document.getElementById('players-grid');
  renderSkeletons(grid, 12);

  try {
    const params = {
      page:     state.page,
      limit:    state.limit,
      position: state.filters.position || undefined,
      club:     state.filters.club     || undefined,
      sort:     state.filters.sort,
      order:    'desc',
    };

    const data = await api.getPlayers(params);
    state.total = data.pagination.total;
    state.pages = data.pagination.pages;

    document.getElementById('results-count').textContent =
      `${state.total} player${state.total !== 1 ? 's' : ''}`;

    if (!data.players.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">🔍</span>
          <h3>No players found</h3>
          <p>Try adjusting your filters</p>
        </div>`;
    } else {
      grid.innerHTML = data.players.map(renderPlayerCard).join('');
    }

    renderPagination(state.page, state.pages);
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><span class="empty-icon">⚠️</span><h3>Failed to load players</h3><p>${err.message}</p></div>`;
  }
}

// ─── Pagination ───────────────────────────────────────────────────────────────
function renderPagination(current, total) {
  const el = document.getElementById('pagination');
  if (total <= 1) { el.innerHTML = ''; return; }

  const pages = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - current) <= 2) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…');
    }
  }

  el.innerHTML = pages.map((p) =>
    p === '…'
      ? `<button class="page-btn" disabled>…</button>`
      : `<button class="page-btn ${p === current ? 'active' : ''}" onclick="loadPlayers(${p})">${p}</button>`
  ).join('');
}

// ─── Filters binding ──────────────────────────────────────────────────────────
function bindFilters() {
  ['position', 'club'].forEach((key) => {
    const el = document.getElementById(`filter-${key}`);
    if (!el) return;
    el.addEventListener('change', () => {
      state.filters[key] = el.value;
      loadPlayers(1);
      loadSuggestions();
    });
  });

  const sortEl = document.getElementById('filter-sort');
  if (sortEl) {
    sortEl.addEventListener('change', () => {
      state.filters.sort = sortEl.value;
      loadPlayers(1);
    });
  }
}

function resetFilters() {
  ['position', 'club'].forEach((key) => {
    const el = document.getElementById(`filter-${key}`);
    if (el) el.value = '';
    state.filters[key] = '';
  });
  const sortEl = document.getElementById('filter-sort');
  if (sortEl) { sortEl.value = 'ratings.overall'; state.filters.sort = 'ratings.overall'; }
  loadPlayers(1);
  loadSuggestions();
}

// ─── Hero search ──────────────────────────────────────────────────────────────
function initHeroSearch() {
  initSearch('hero-search', 'search-dropdown', (player) => {
    if (player) openProfile(player.slug);
  });
}

// ─── Suggestions ──────────────────────────────────────────────────────────────
async function loadSuggestions() {
  const row = document.getElementById('suggestions-row');
  const basisEl = document.getElementById('suggestion-basis');
  row.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton" style="height:80px;border-radius:14px"></div>').join('');

  try {
    const players = await api.getSuggestions({
      position: state.filters.position || undefined,
      limit: 6,
    });

    row.innerHTML = players.map(renderSuggestionCard).join('');

    const bases = [...new Set(players.map((p) => p.suggestion_basis).filter(Boolean))];
    if (bases.length) {
      const label = bases.includes('advanced') ? 'Based on xG & advanced stats'
                  : bases.includes('basic')    ? 'Based on basic stats'
                  :                              'Based on profile data';
      basisEl.textContent = label;
      basisEl.classList.remove('hidden');
    } else {
      basisEl.classList.add('hidden');
    }
  } catch {
    row.innerHTML = '';
  }
}
