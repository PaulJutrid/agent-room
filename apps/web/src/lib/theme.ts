export type ThemeMode = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'agent-room:theme';

const listeners = new Set<(mode: ThemeMode) => void>();

export function parseThemeMode(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function resolveIsDark(mode: ThemeMode, systemDark: boolean): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return systemDark;
}

export function nextThemeMode(mode: ThemeMode): ThemeMode {
  if (mode === 'system') return 'dark';
  if (mode === 'dark') return 'light';
  return 'system';
}

export function readThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    return parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const isDark = resolveIsDark(mode, getSystemDark());
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.dataset.themeMode = mode;
  root.style.colorScheme = isDark ? 'dark' : 'light';
}

export function setThemeMode(mode: ThemeMode): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors (private mode / quota).
    }
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    applyThemeMode(mode);
    void root.offsetHeight;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => root.classList.remove('theme-switching'));
    } else {
      root.classList.remove('theme-switching');
    }
  } else {
    applyThemeMode(mode);
  }
  for (const listener of listeners) listener(mode);
}

export function subscribeThemeMode(listener: (mode: ThemeMode) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function initThemeSync(): () => void {
  applyThemeMode(readThemeMode());
  if (typeof window === 'undefined') return () => {};

  const media = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  const onMediaChange = () => {
    if (readThemeMode() === 'system') applyThemeMode('system');
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    const mode = readThemeMode();
    applyThemeMode(mode);
    for (const listener of listeners) listener(mode);
  };

  media?.addEventListener?.('change', onMediaChange);
  window.addEventListener('storage', onStorage);

  return () => {
    media?.removeEventListener?.('change', onMediaChange);
    window.removeEventListener('storage', onStorage);
  };
}
