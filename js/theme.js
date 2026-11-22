(function () {
  var STORAGE_KEY = 'portfolio-theme';
  var THEME_DARK = 'dark';
  var THEME_LIGHT = 'light';

  function getStoredTheme() {
    try {
      return localStorage.getItem(STORAGE_KEY) || THEME_DARK;
    } catch (e) {
      return THEME_DARK;
    }
  }

  function setTheme(theme) {
    if (theme === THEME_LIGHT) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {}
    updateToggleIcon(theme);
  }

  function updateToggleIcon(theme) {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    btn.setAttribute('aria-label', theme === THEME_LIGHT ? 'Switch to dark mode' : 'Switch to light mode');
    btn.textContent = theme === THEME_LIGHT ? '\u263E' : '\u263C'; // moon / sun
  }

  function init() {
    var theme = getStoredTheme();
    setTheme(theme);

    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'light' ? THEME_DARK : THEME_LIGHT;
        setTheme(next);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

// Midas nav shine. It lives in this file because theme.js is the one script every
// long page already loads. The "midas" link shines for the first 30 seconds of a
// visit and then stops, including on pages opened later in the same visit.
(function () {
  var FIRST_VISIT_KEY = 'portfolio-first-visit-at';
  var SHINE_WINDOW_MS = 30000;
  var SHINE_CLASS = 'midas-shine-on';

  // The time this visit started. sessionStorage lasts for the tab, so every page
  // opened in the same visit reads the same start time.
  function readFirstVisitTime() {
    var now = Date.now();
    try {
      var storedTime = Number(sessionStorage.getItem(FIRST_VISIT_KEY));
      if (storedTime > 0) {
        return storedTime;
      }
      sessionStorage.setItem(FIRST_VISIT_KEY, String(now));
    } catch (storageError) {
      // Storage is blocked (private mode, strict settings): treat this page as the start.
    }
    return now;
  }

  function prefersReducedMotion() {
    var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    return reducedMotionQuery.matches;
  }

  function startMidasShine() {
    var midasLink = document.querySelector('.sidebar nav a.nav-midas');
    if (!midasLink || prefersReducedMotion()) {
      return;
    }
    var elapsedMs = Date.now() - readFirstVisitTime();
    var remainingMs = SHINE_WINDOW_MS - elapsedMs;
    if (remainingMs <= 0) {
      return;
    }

    function removeShine() {
      midasLink.classList.remove(SHINE_CLASS);
    }

    // Stop at the end of the sweep that is running, so the band never cuts off midway.
    function stopAfterCurrentSweep() {
      midasLink.addEventListener('animationiteration', removeShine, { once: true });
    }

    midasLink.classList.add(SHINE_CLASS);
    setTimeout(stopAfterCurrentSweep, remainingMs);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startMidasShine);
  } else {
    startMidasShine();
  }
})();
