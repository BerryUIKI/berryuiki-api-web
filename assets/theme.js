/* BerryUIKI API — theme bootstrap. Loaded synchronously in <head> so the
   saved theme is on <html data-theme> before the stylesheets paint.
   Default is the brand's dark canvas; light is an explicit toggle.
   Stored in localStorage["bai.theme"] (light | dark; absent = dark). */
(function () {
  var KEY = 'bai.theme';
  var root = document.documentElement;

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (error) {
      return null;
    }
  }

  function effective() {
    return stored() || 'dark';
  }

  function apply(mode) {
    root.dataset.theme = mode;
    root.style.colorScheme = mode;
  }

  function sync() {
    var mode = effective();
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].setAttribute('aria-pressed', String(mode === 'light'));
    }
    try {
      document.dispatchEvent(new CustomEvent('berry:themechange', { detail: { mode: mode } }));
    } catch (error) {
      /* older browsers */
    }
  }

  apply(effective());

  window.BerryTheme = {
    get: effective,
    set: function (mode) {
      if (mode !== 'light' && mode !== 'dark') return;
      try {
        localStorage.setItem(KEY, mode);
      } catch (error) {
        /* private mode: the toggle still works for this page after apply() */
      }
      apply(mode);
      sync();
    },
    toggle: function () {
      window.BerryTheme.set(effective() === 'dark' ? 'light' : 'dark');
    }
  };

  document.addEventListener('DOMContentLoaded', sync);
})();
