// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute } from '@tanstack/react-router';
import { HostGroupsPage } from '@/features/host-groups/host-groups-page';

export const Route = createFileRoute('/_app/host-groups')({
  component: HostGroupsPage,
});
