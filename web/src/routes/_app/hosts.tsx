// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute } from '@tanstack/react-router';
import { HostsPage } from '@/features/hosts/hosts-page';

export const Route = createFileRoute('/_app/hosts')({
  component: HostsPage,
});
