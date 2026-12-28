// SPDX-License-Identifier: AGPL-3.0-only
import { applyTheme, THEMES, useTheme, type ThemeId } from '@/shared/lib/theme';
import { useI18n } from '@/shared/lib/i18n';

export function ThemePicker() {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <select
      value={theme}
      onChange={(event) => applyTheme(event.target.value as ThemeId)}
      aria-label={t('header.theme')}
      className="h-8 max-w-44 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
    >
      <optgroup label={t('header.themesLight')}>
        {THEMES.filter((meta) => meta.kind === 'light').map((meta) => (
          <option key={meta.id} value={meta.id}>
            {meta.name}
          </option>
        ))}
      </optgroup>
      <optgroup label={t('header.themesDark')}>
        {THEMES.filter((meta) => meta.kind === 'dark').map((meta) => (
          <option key={meta.id} value={meta.id}>
            {meta.name}
          </option>
        ))}
      </optgroup>
    </select>
  );
}
