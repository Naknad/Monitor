// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it } from 'vitest';
import { applyTheme, currentTheme, initTheme, THEMES, themeMeta } from './theme';

afterEach(() => {
  localStorage.clear();
  applyTheme('default-light');
});

describe('theme registry', () => {
  it('exposes the full theme set with correct kinds', () => {
    expect(THEMES).toHaveLength(15);
    expect(themeMeta('dracula').kind).toBe('dark');
    expect(themeMeta('catppuccin-macchiato').kind).toBe('dark');
    expect(themeMeta('gruvbox-light-soft').kind).toBe('light');
    expect(themeMeta('ayu-mirage').kind).toBe('dark');
    expect(themeMeta('ayu-light').kind).toBe('light');
  });
});

describe('applyTheme', () => {
  it('sets the data-theme attribute and toggles the dark class by kind', () => {
    applyTheme('catppuccin-mocha');
    expect(document.documentElement.dataset.theme).toBe('catppuccin-mocha');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    applyTheme('gruvbox-light-medium');
    expect(document.documentElement.dataset.theme).toBe('gruvbox-light-medium');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('monitor.theme')).toBe('gruvbox-light-medium');
  });
});

describe('initTheme', () => {
  it('restores the stored theme', () => {
    localStorage.setItem('monitor.theme', 'ayu-mirage');
    initTheme();
    expect(currentTheme()).toBe('ayu-mirage');
  });

  it('migrates the legacy binary choice', () => {
    localStorage.setItem('monitor.theme', 'dark');
    initTheme();
    expect(currentTheme()).toBe('default-dark');
  });

  it('falls back to default light for unknown values', () => {
    localStorage.setItem('monitor.theme', 'neon');
    initTheme();
    expect(currentTheme()).toBe('default-light');
  });
});
