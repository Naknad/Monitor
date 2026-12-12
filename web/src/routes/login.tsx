// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute, redirect } from '@tanstack/react-router';
import { LoginPage } from '@/features/auth/login-page';
import { session } from '@/shared/api/session';

export const Route = createFileRoute('/login')({
  beforeLoad: () => {
    if (session.get() !== null) {
      throw redirect({ to: '/' });
    }
  },
  component: LoginPage,
});
