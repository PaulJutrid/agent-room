(function () {
  var key = 'agent-room:theme';
  var mode = 'system';
  try {
    var stored = window.localStorage.getItem(key);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      mode = stored;
    }
  } catch (e) {}

  var systemDark = false;
  try {
    systemDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {}

  var isDark = mode === 'dark' || (mode !== 'light' && systemDark);
  var root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.dataset.themeMode = mode;
  root.style.colorScheme = isDark ? 'dark' : 'light';
})();
