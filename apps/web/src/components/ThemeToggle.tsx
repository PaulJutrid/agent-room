import { useEffect, useState } from 'react';
import { nextThemeMode, readThemeMode, setThemeMode, subscribeThemeMode, type ThemeMode } from '../lib/theme.js';

const LABELS: Record<ThemeMode, string> = {
  system: 'Auto',
  dark: 'Dark',
  light: 'Light',
};

const TITLES: Record<ThemeMode, string> = {
  system: 'Theme: Follow system (click for Dark)',
  dark: 'Theme: Dark (click for Light)',
  light: 'Theme: Light (click for Auto)',
};

function ThemeIcon({ mode }: { mode: ThemeMode }) {
  if (mode === 'dark') {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    );
  }
  if (mode === 'light') {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}

export function ThemeToggle({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const [mode, setMode] = useState<ThemeMode>(readThemeMode);

  useEffect(() => {
    setMode(readThemeMode());
    return subscribeThemeMode(setMode);
  }, []);

  const heightClass = compact ? 'h-8 px-2.5 text-[12px]' : 'h-9 px-3 text-xs sm:text-sm';

  return (
    <button
      type="button"
      onClick={() => setThemeMode(nextThemeMode(mode))}
      title={TITLES[mode]}
      aria-label={TITLES[mode]}
      data-testid="theme-toggle"
      data-theme-mode={mode}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper font-medium text-ink transition hover:border-line-strong hover:bg-paper-2 ${heightClass} ${className}`}
    >
      <ThemeIcon mode={mode} />
      <span className="hidden sm:inline">{LABELS[mode]}</span>
    </button>
  );
}

export function FloatingThemeToggle() {
  return (
    <div className="fixed bottom-4 right-4 z-40">
      <ThemeToggle compact className="shadow-card" />
    </div>
  );
}
