// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'monitor.theme';

export type ThemeKind = 'light' | 'dark';

export type ThemeId =
  | 'default-light'
  | 'default-dark'
  | 'dracula'
  | 'one-dark-pro'
  | 'catppuccin-mocha'
  | 'catppuccin-macchiato'
  | 'gruvbox-dark-hard'
  | 'gruvbox-dark-medium'
  | 'gruvbox-dark-soft'
  | 'gruvbox-light-hard'
  | 'gruvbox-light-medium'
  | 'gruvbox-light-soft'
  | 'ayu-dark'
  | 'ayu-mirage'
  | 'ayu-light';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  kind: ThemeKind;
}

const THEME_MAP: Record<ThemeId, ThemeMeta> = {
  'default-light': { id: 'default-light', name: 'Default Light', kind: 'light' },
  'default-dark': { id: 'default-dark', name: 'Default Dark', kind: 'dark' },
  dracula: { id: 'dracula', name: 'Dracula', kind: 'dark' },
  'one-dark-pro': { id: 'one-dark-pro', name: 'One Dark Pro', kind: 'dark' },
  'catppuccin-mocha': { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', kind: 'dark' },
  'catppuccin-macchiato': {
    id: 'catppuccin-macchiato',
    name: 'Catppuccin Macchiato',
    kind: 'dark',
  },
  'gruvbox-dark-hard': { id: 'gruvbox-dark-hard', name: 'Gruvbox Dark Hard', kind: 'dark' },
  'gruvbox-dark-medium': { id: 'gruvbox-dark-medium', name: 'Gruvbox Dark Medium', kind: 'dark' },
  'gruvbox-dark-soft': { id: 'gruvbox-dark-soft', name: 'Gruvbox Dark Soft', kind: 'dark' },
  'gruvbox-light-hard': { id: 'gruvbox-light-hard', name: 'Gruvbox Light Hard', kind: 'light' },
  'gruvbox-light-medium': {
    id: 'gruvbox-light-medium',
    name: 'Gruvbox Light Medium',
    kind: 'light',
  },
  'gruvbox-light-soft': { id: 'gruvbox-light-soft', name: 'Gruvbox Light Soft', kind: 'light' },
  'ayu-dark': { id: 'ayu-dark', name: 'Ayu Dark', kind: 'dark' },
  'ayu-mirage': { id: 'ayu-mirage', name: 'Ayu Mirage', kind: 'dark' },
  'ayu-light': { id: 'ayu-light', name: 'Ayu Light', kind: 'light' },
};

export const THEMES: ThemeMeta[] = Object.values(THEME_MAP);

export function themeMeta(id: ThemeId): ThemeMeta {
  return THEME_MAP[id];
}

function isThemeId(value: string): value is ThemeId {
  return value in THEME_MAP;
}

function storedTheme(): ThemeId {
  const stored = localStorage.getItem(STORAGE_KEY);
  // Pre-registry installs stored the binary 'light'/'dark' choice.
  if (stored === 'light') {
    return 'default-light';
  }
  if (stored === 'dark') {
    return 'default-dark';
  }
  return stored !== null && isThemeId(stored) ? stored : 'default-light';
}

const listeners = new Set<() => void>();

export function currentTheme(): ThemeId {
  const applied = document.documentElement.dataset.theme;
  return applied !== undefined && isThemeId(applied) ? applied : storedTheme();
}

export function applyTheme(id: ThemeId): void {
  const meta = THEME_MAP[id];
  document.documentElement.dataset.theme = id;
  document.documentElement.classList.toggle('dark', meta.kind === 'dark');
  localStorage.setItem(STORAGE_KEY, id);
  for (const listener of listeners) {
    listener();
  }
}

export function initTheme(): void {
  applyTheme(storedTheme());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribeTheme, currentTheme, currentTheme);
}
