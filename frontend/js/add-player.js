const positionEl   = document.getElementById('position');
const sectionGK    = document.getElementById('section-gk');
const sectionDef   = document.getElementById('section-def');
const rowGoals     = document.getElementById('row-goals');
const rowAssists   = document.getElementById('row-assists');
const rowClearances= document.getElementById('row-clearances');
const rowBlocks    = document.getElementById('row-blocks');
const rowKeyPasses = document.getElementById('row-key-passes');

positionEl.addEventListener('change', () => {
  const pos = positionEl.value;

  sectionGK.style.display  = pos === 'Goalkeeper' ? '' : 'none';
  sectionDef.style.display = (pos === 'Defender' || pos === 'Midfielder') ? '' : 'none';

  // GKs don't score goals — hide those rows
  rowGoals.style.display   = pos === 'Goalkeeper' ? 'none' : '';
  rowAssists.style.display = pos === 'Goalkeeper' ? 'none' : '';

  // Clearances and blocks are defender-specific
  rowClearances.style.display = pos === 'Defender' ? '' : 'none';
  rowBlocks.style.display     = pos === 'Defender' ? '' : 'none';

  // Key passes shown for midfielders only
  rowKeyPasses.style.display = pos === 'Midfielder' ? '' : 'none';
});

document.getElementById('add-player-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const errorEl = document.getElementById('form-error');
  const btn     = document.getElementById('submit-btn');
  errorEl.classList.add('hidden');

  btn.disabled = true;
  btn.querySelector('.btn-auth-text').classList.add('hidden');
  btn.querySelector('.btn-auth-spinner').classList.remove('hidden');

  const form = new FormData(e.target);
  const body = Object.fromEntries(
    [...form.entries()].filter(([, v]) => v !== '')
  );

  try {
    const res  = await fetch('/api/players', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
    });
    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent = data.error || 'Something went wrong.';
      errorEl.classList.remove('hidden');
      return;
    }

    showToast(`${data.name} added to the database`);
    setTimeout(() => window.location.href = '/player/' + data.slug, 1000);

  } catch {
    errorEl.textContent = 'Network error — is the server running?';
    errorEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-auth-text').classList.remove('hidden');
    btn.querySelector('.btn-auth-spinner').classList.add('hidden');
  }
});
