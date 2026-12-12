// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute } from '@tanstack/react-router';
import { ProblemsPage } from '@/features/problems/problems-page';

export const Route = createFileRoute('/_app/problems')({
  component: ProblemsPage,
});
