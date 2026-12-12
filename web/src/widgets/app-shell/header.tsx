// SPDX-License-Identifier: AGPL-3.0-only
import { LogOut } from '@/shared/ui/icons';
import type { SessionUser } from '@/shared/api/session';
import { Button } from '@/shared/ui/button';
import { ThemeToggle } from '@/shared/ui/theme-toggle';

function displayName(user: SessionUser): string {
  const fullName = [user.name, user.surname].filter(Boolean).join(' ');
  return fullName !== '' ? fullName : user.username;
}

export function Header({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-end gap-3 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
      <ThemeToggle />
      <span className="text-sm text-slate-600 dark:text-slate-300">{displayName(user)}</span>
      <Button variant="ghost" size="sm" onClick={onLogout}>
        <LogOut aria-hidden />
        Sign out
      </Button>
    </header>
  );
}
