// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { Moon, Sun } from '@/shared/ui/icons';
import { applyTheme, currentTheme, type Theme } from '@/shared/lib/theme';
import { Button } from './button';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Switch to ${next} theme`}
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
    >
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  );
}
