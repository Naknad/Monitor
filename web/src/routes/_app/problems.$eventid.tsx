// SPDX-License-Identifier: AGPL-3.0-only
import { createFileRoute } from '@tanstack/react-router';
import { ProblemDetailsPage } from '@/features/problems/problem-details-page';

export const Route = createFileRoute('/_app/problems/$eventid')({
  component: ProblemDetailsPage,
});