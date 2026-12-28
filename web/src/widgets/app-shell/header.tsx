// SPDX-License-Identifier: AGPL-3.0-only
import { LogOut } from '@/shared/ui/icons';
import type { SessionUser } from '@/shared/api/session';
import { useI18n, type Locale } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import { ThemeToggle } from '@/shared/ui/theme-toggle';

function displayName(user: SessionUser): string {
  const fullName = [user.name, user.surname].filter(Boolean).join(' ');
  return fullName !== '' ? fullName : user.username;
}

export function Header({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const { locale, t, setLocale } = useI18n();

  return (
    <header className="flex h-14 shrink-0 items-center justify-end gap-3 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
      <select
        value={locale}
        onChange={(event) => setLocale(event.target.value as Locale)}
        aria-label={t('header.language')}
        className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <option value="en">English</option>
        <option value="ru">Русский</option>
      </select>
      <ThemeToggle />
      <span className="text-sm text-slate-600 dark:text-slate-300">{displayName(user)}</span>
      <Button variant="ghost" size="sm" onClick={onLogout}>
        <LogOut aria-hidden />
        {t('header.signOut')}
      </Button>
    </header>
  );
}
