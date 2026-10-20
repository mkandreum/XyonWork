// Arranque: limpia service workers antiguos, detecta versiones nuevas y caduca la sesión.
// Fichero externo (no <script> incrustado) para que la CSP no necesite 'unsafe-inline' en scripts.
(function () {
  // 1. KILL all service workers and caches immediately
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (r) { r.unregister(); });
    });
  }
  if ('caches' in window) {
    caches.keys().then(function (names) {
      names.forEach(function (n) { caches.delete(n); });
    });
  }

  // 2. Version check - reload if new deploy detected
  var ASSET_VERSION = '1773138926';
  try {
    var stored = localStorage.getItem('asset_version');
    if (stored && stored !== ASSET_VERSION && ASSET_VERSION !== '__BUILD_' + 'VERSION__') {
      localStorage.setItem('asset_version', ASSET_VERSION);
      window.location.reload(true);
      return;
    }
    if (ASSET_VERSION !== '__BUILD_' + 'VERSION__') {
      localStorage.setItem('asset_version', ASSET_VERSION);
    }
  } catch (e) { }

  // 3. Poll /api/version every 2 min for new deploys
  function checkServerVersion() {
    fetch('/api/version', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.version) return;
        // Compare against baked build version to avoid reload loops
        if (data.version !== ASSET_VERSION) {
          var reloadedForVersion = sessionStorage.getItem('reloaded_for_version');
          if (reloadedForVersion === data.version) return;
          sessionStorage.setItem('reloaded_for_version', data.version);
          localStorage.setItem('asset_version', data.version);
          window.location.reload();
        }
      })
      .catch(function () { });
  }
  setTimeout(checkServerVersion, 3000);
  setInterval(checkServerVersion, 2 * 60 * 1000);

  // 4. Session expiry guard: cookie session (sessionExp) or a legacy token
  try {
    var expired = false;
    var token = localStorage.getItem('token');
    var sessionExp = Number(localStorage.getItem('sessionExp') || 0);
    if (token) {
      var parts = token.split('.');
      var payload = parts.length === 3 ? JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) : null;
      expired = !payload || !payload.exp || (payload.exp * 1000) < Date.now();
    } else if (localStorage.getItem('user')) {
      expired = !sessionExp || sessionExp < Date.now();
    }
    if (expired) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('sessionExp');
      if (window.location.pathname !== '/login' &&
        window.location.pathname !== '/register' &&
        window.location.pathname !== '/forgot-password' &&
        window.location.pathname !== '/reset-password') {
        window.location.replace('/login?expired=1');
      }
    }
  } catch (e) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

})();
