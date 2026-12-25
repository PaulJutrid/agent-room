import { describe, expect, it } from 'vitest';
import { nextThemeMode, parseThemeMode, resolveIsDark } from './theme.js';

describe('theme helpers', () => {
  it('parses stored theme values and falls back to system', () => {
    expect(parseThemeMode('dark')).toBe('dark');
    expect(parseThemeMode('light')).toBe('light');
    expect(parseThemeMode('system')).toBe('system');
    expect(parseThemeMode(null)).toBe('system');
    expect(parseThemeMode(undefined)).toBe('system');
    expect(parseThemeMode('sepia')).toBe('system');
  });

  it('resolves dark state based on explicit mode or system preference', () => {
    expect(resolveIsDark('dark', false)).toBe(true);
    expect(resolveIsDark('dark', true)).toBe(true);
    expect(resolveIsDark('light', false)).toBe(false);
    expect(resolveIsDark('light', true)).toBe(false);
    expect(resolveIsDark('system', true)).toBe(true);
    expect(resolveIsDark('system', false)).toBe(false);
  });

  it('cycles system -> dark -> light -> system', () => {
    expect(nextThemeMode('system')).toBe('dark');
    expect(nextThemeMode('dark')).toBe('light');
    expect(nextThemeMode('light')).toBe('system');
  });
});
