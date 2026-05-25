/**
 * compare.js — Compare page logic
 *
 * Position rules:
 *   - Player B must match Player A's position (toast + block if mismatch)
 *   - Changing Player A clears Player B if positions differ
 *
 * Input clearing:
 *   - Editing either search input immediately clears the corresponding slug
 *     so a slug is only "live" while a confirmed dropdown selection is in effect
 */

const compareState = {
  slugA:     null,
  slugB:     null,
  positionA: null,
  positionB: null,
  seasonA:   '',
  seasonB:   '',
};

function initCompare() {
  const inputA = document.getElementById('compare-search-a');
  const inputB = document.getElementById('compare-search-b');

  // ── Clearing on keystroke ─────────────────────────────────────────────────
  // Any manual edit invalidates the confirmed selection immediately.
  // Programmatic assignment (input.value = ...) does NOT fire 'input', so
  // dropdown selection still works correctly.
  inputA?.addEventListener('input', () => {
    compareState.slugA     = null;
    compareState.positionA = null;
    document.getElementById('compare-result')?.classList.add('hidden');
  });

  inputB?.addEventListener('input', () => {
    compareState.slugB     = null;
    compareState.positionB = null;
    document.getElementById('compare-result')?.classList.add('hidden');
  });

  // ── Player A ──────────────────────────────────────────────────────────────
  initSearch('compare-search-a', 'compare-dropdown-a', (player) => {
    if (!player) {
      compareState.slugA = null;
      compareState.positionA = null;
      document.getElementById('compare-result')?.classList.add('hidden');
      return;
    }

    // If B is already locked in with a different position, clear B
    if (compareState.slugB && compareState.positionB &&
        player.position?.toLowerCase() !== compareState.positionB?.toLowerCase()) {
      showToast(`Position changed to ${player.position} — Player B cleared.`);
      compareState.slugB     = null;
      compareState.positionB = null;
      if (inputB) inputB.value = '';
      populateSeasonDropdown('compare-season-b', null);
    }

    compareState.slugA     = player.slug;
    compareState.positionA = player.position;
    populateSeasonDropdown('compare-season-a', player);
    toggleSeasonRow();
    maybeRunCompare();
  });

  // ── Player B ──────────────────────────────────────────────────────────────
  initSearch('compare-search-b', 'compare-dropdown-b', (player) => {
    if (!player) {
      compareState.slugB     = null;
      compareState.positionB = null;
      return;
    }

    if (compareState.positionA && player.position &&
        player.position.toLowerCase() !== compareState.positionA.toLowerCase()) {
      showToast(`Can only compare ${compareState.positionA}s — ${player.name} is a ${player.position}.`);
      if (inputB) inputB.value = '';
      return;
    }

    compareState.slugB     = player.slug;
    compareState.positionB = player.position;
    populateSeasonDropdown('compare-season-b', player);
    toggleSeasonRow();
    maybeRunCompare();
  });

  // ── Season dropdowns ──────────────────────────────────────────────────────
  document.getElementById('compare-season-a')?.addEventListener('change', (e) => {
    compareState.seasonA = e.target.value;
    maybeRunCompare();
  });

  document.getElementById('compare-season-b')?.addEventListener('change', (e) => {
    compareState.seasonB = e.target.value;
    maybeRunCompare();
  });
}

function populateSeasonDropdown(selectId, player) {
  const select = document.getElementById(selectId);
  if (!select) return;

  const history     = player?.season_history || [];
  const statsSeason = player?.stats?.season;

  if (!history.length) {
    select.innerHTML = '';
    return;
  }

  // The season matching player.stats gets value="" so the backend uses player.stats
  // directly (which has the full stat set including API-Football fields).
  // Every other season uses its explicit label for a season_history lookup.
  select.innerHTML = history.map(h => {
    const val = h.season === statsSeason ? '' : h.season;
    return `<option value="${val}">${h.season}</option>`;
  }).join('');

  select.value = '';
}

function toggleSeasonRow() {
  const row = document.getElementById('compare-seasons');
  if (row && (compareState.slugA || compareState.slugB)) row.classList.remove('hidden');
}

async function maybeRunCompare() {
  const { slugA, slugB, seasonA, seasonB } = compareState;
  if (!slugA || !slugB) return;

  const resultEl = document.getElementById('compare-result');
  resultEl.classList.remove('hidden');
  resultEl.innerHTML = `<div class="loading-grid"><div class="skeleton" style="height:300px"></div></div>`;

  try {
    const data = await api.comparePlayers(slugA, slugB, seasonA, seasonB);
    resultEl.innerHTML = renderCompare(data);
  } catch (err) {
    resultEl.innerHTML = `<p style="color:var(--red);padding:20px">${err.message}</p>`;
  }
}
