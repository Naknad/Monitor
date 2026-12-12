// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute, redirect } from '@tanstack/react-router';
import { session } from '@/shared/api/session';
import { AppLayout } from '@/widgets/app-shell/app-layout';

export const Route = createFileRoute('/_app')({
  beforeLoad: () => {
    if (session.get() === null) {
      throw redirect({ to: '/login' });
    }
  },
  component: AppLayout,
});
