// SPDX-License-Identifier: AGPL-3.0-only
import { Moon, Sun } from '@/shared/ui/icons';
import { applyTheme, useTheme } from '@/shared/lib/theme';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from './button';

export function ThemeToggle() {
  const theme = useTheme();
  const { t } = useI18n();
  const next = theme === 'dark' ? 'light' : 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t(next === 'dark' ? 'header.themeToDark' : 'header.themeToLight')}
      onClick={() => applyTheme(next)}
    >
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  );
}
