/**
 * search.js — Autocomplete / type-ahead search dropdowns
 */

function initSearch(inputId, dropdownId, onSelect) {
  const input    = document.getElementById(inputId);
  const dropdown = document.getElementById(dropdownId);
  if (!input || !dropdown) return;

  let debounceTimer;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const q = input.value.trim();
    if (!q) { dropdown.classList.add('hidden'); return; }

    debounceTimer = setTimeout(async () => {
      try {
        const results = await api.searchPlayers(q, 8);
        renderDropdown(dropdown, results, onSelect, input);
      } catch {
        dropdown.classList.add('hidden');
      }
    }, 250);
  });

  // Close on outside click
  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.classList.add('hidden');
    }
  });

  // Keyboard navigation
  input.addEventListener('keydown', (e) => {
    const items = dropdown.querySelectorAll('.dropdown-item');
    const current = dropdown.querySelector('.dropdown-item.focused');
    let idx = [...items].indexOf(current);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      idx = Math.min(idx + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle('focused', i === idx));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      idx = Math.max(idx - 1, 0);
      items.forEach((el, i) => el.classList.toggle('focused', i === idx));
    } else if (e.key === 'Enter' && current) {
      current.click();
    } else if (e.key === 'Escape') {
      dropdown.classList.add('hidden');
    }
  });
}

function renderDropdown(dropdown, players, onSelect, input) {
  if (!players.length) {
    dropdown.innerHTML = `<div class="dropdown-item"><div class="di-info"><div class="di-name" style="color:var(--text-2)">No results found</div></div></div>`;
    dropdown.classList.remove('hidden');
    return;
  }

  dropdown.innerHTML = players.map((p) => `
    <div class="dropdown-item" data-slug="${p.slug}">
      <div class="di-avatar">${initials(p.name)}</div>
      <div class="di-info">
        <div class="di-name">${p.name}</div>
        <div class="di-meta">${p.club || ''} · ${p.position || ''}</div>
      </div>
      <span class="di-badge">${p.position || ''}</span>
    </div>`).join('');

  dropdown.querySelectorAll('.dropdown-item').forEach((el) => {
    el.addEventListener('click', () => {
      const slug = el.dataset.slug;
      const player = players.find((p) => p.slug === slug);
      input.value = player?.name || '';
      dropdown.classList.add('hidden');
      onSelect(player);
    });
  });

  dropdown.classList.remove('hidden');
}
