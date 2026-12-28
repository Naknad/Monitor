// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it } from 'vitest';
import { en } from './locales/en';
import { ru } from './locales/ru';
import { setLocale, translate } from './i18n';

afterEach(() => {
  setLocale('en');
});

describe('translate', () => {
  it('interpolates parameters in both locales', () => {
    expect(translate('en', 'common.showingOf', { shown: 5, total: 12 })).toBe(
      'Showing 5 of 12 items',
    );
    expect(translate('ru', 'common.showingOf', { shown: 5, total: 12 })).toBe('Показано 5 из 12');
    expect(translate('ru', 'latest.executeNowAria', { name: 'CPU load' })).toBe(
      'Выполнить сейчас: CPU load',
    );
  });

  it('returns the raw message when no parameters are given', () => {
    expect(translate('en', 'problems.title')).toBe('Problems');
    expect(translate('ru', 'problems.title')).toBe('Проблемы');
  });
});

describe('dictionaries', () => {
  it('provides a non-empty Russian message for every English key', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(ru[key].trim(), key).not.toBe('');
    }
  });
});

describe('setLocale', () => {
  it('persists the choice for the next session', () => {
    setLocale('ru');
    expect(localStorage.getItem('monitor.locale')).toBe('ru');
  });
});
