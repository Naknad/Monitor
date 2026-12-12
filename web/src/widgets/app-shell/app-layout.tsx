// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect } from 'react';
import { Outlet, useNavigate } from '@tanstack/react-router';
import { logout } from '@/features/auth/api';
import { useSession } from '@/shared/api/session';
import { Header } from './header';
import { Sidebar } from './sidebar';

export function AppLayout() {
  const current = useSession();
  const navigate = useNavigate();

  // The RPC client clears the session on any "session expired" API error;
  // this reacts to that (and to logout) from every mounted page at once.
  useEffect(() => {
    if (current === null) {
      void navigate({ to: '/login' });
    }
  }, [current, navigate]);

  if (current === null) {
    return null;
  }

  async function handleLogout(): Promise<void> {
    await logout();
    await navigate({ to: '/login' });
  }

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={current.user} onLogout={() => void handleLogout()} />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
