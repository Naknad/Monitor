// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute } from '@tanstack/react-router';
import { LatestDataPage } from '@/features/latest-data/latest-data-page';

export const Route = createFileRoute('/_app/latest-data')({
  component: LatestDataPage,
});
