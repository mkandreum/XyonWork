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
  // __BUILD_VERSION__ lo sustituye scripts/stamp-boot.js al compilar (postbuild): si se
  // queda fijo, nunca coincide con /api/version y la pagina se recarga sola sin parar.
  var ASSET_VERSION = '__BUILD_VERSION__';
  var versionStamped = ASSET_VERSION !== '__BUILD_' + 'VERSION__';
  // En /reset-password el token de un solo uso vive en la URL (la app lo quita del
  // address bar al montar): recargar aqui dejaria el enlace inservible ("Enlace roto").
  var isResetFlow = window.location.pathname === '/reset-password';
  try {
    var stored = localStorage.getItem('asset_version');
    if (stored && stored !== ASSET_VERSION && versionStamped) {
      localStorage.setItem('asset_version', ASSET_VERSION);
      if (!isResetFlow) {
        window.location.reload(true);
        return;
      }
    }
    if (versionStamped) {
      localStorage.setItem('asset_version', ASSET_VERSION);
    }
  } catch (e) { }

  // 3. Poll /api/version every 2 min for new deploys
  function checkServerVersion() {
    if (!versionStamped) return; // dev o build sin sellar: nunca recargar por version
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
          if (!isResetFlow) window.location.reload();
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
