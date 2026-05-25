/**
 * watcher.js — Polls /api/updates/poll every 5 seconds.
 * When the player count changes (insert or delete via Compass / mongosh),
 * shows a toast and refreshes whichever data panels are on the current page.
 */
(function () {
  let lastCount = null;

  async function poll() {
    try {
      const res = await fetch('/api/updates/poll');
      if (!res.ok) return;
      const { count, latest } = await res.json();

      if (lastCount !== null && count !== lastCount) {
        const diff = count - lastCount;

        if (diff > 0) {
          const name = latest?.name ? ` · ${latest.name}` : '';
          showToast(`${diff} player${diff > 1 ? 's' : ''} added${name}`);
        } else {
          showToast(`${Math.abs(diff)} player${Math.abs(diff) > 1 ? 's' : ''} removed from database`);
        }

        // Explore page
        if (typeof loadPlayers    === 'function') loadPlayers(1);
        if (typeof loadSuggestions === 'function') loadSuggestions();

        // Analytics page
        if (typeof loadDashboard      === 'function') loadDashboard();
        if (typeof loadTopPerformers  === 'function') loadTopPerformers();
        if (typeof loadLeaderboard    === 'function') loadLeaderboard();
        if (typeof loadDistribution   === 'function') loadDistribution();
      }

      lastCount = count;
    } catch (_) {}
  }

  // Wait for page to finish loading before first poll
  setTimeout(() => {
    poll();
    setInterval(poll, 5000);
  }, 2000);
})();
