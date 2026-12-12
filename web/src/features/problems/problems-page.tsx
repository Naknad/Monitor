// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/rpc';
import { SEVERITIES, SEVERITY_META, type Severity } from '@/shared/api/severity';
import { cn } from '@/shared/lib/cn';
import { formatTimestamp } from '@/shared/lib/time';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchProblems } from './api';
import { ProblemsTable } from './problems-table';

const REFRESH_INTERVAL_MS = 30_000;

export function ProblemsPage() {
  const [severities, setSeverities] = useState<Severity[]>([]);
  const [hideResolved, setHideResolved] = useState(false);

  const problems = useQuery({
    queryKey: ['problems', severities],
    queryFn: () => fetchProblems(severities),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const rows = (problems.data ?? []).filter((problem) => !hideResolved || !problem.resolved);

  function toggleSeverity(severity: Severity): void {
    setSeverities((current) =>
      current.includes(severity)
        ? current.filter((value) => value !== severity)
        : [...current, severity],
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Problems</h1>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {problems.isFetching && <Spinner className="size-4" />}
          {problems.dataUpdatedAt > 0 && (
            <span>Updated {formatTimestamp(problems.dataUpdatedAt / 1000)}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SEVERITIES.map((severity) => (
          <button
            key={severity}
            type="button"
            aria-pressed={severities.includes(severity)}
            onClick={() => toggleSeverity(severity)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
              severities.includes(severity)
                ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
            )}
          >
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: SEVERITY_META[severity].color }}
              aria-hidden
            />
            {SEVERITY_META[severity].label}
          </button>
        ))}

        <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={hideResolved}
            onChange={(event) => setHideResolved(event.target.checked)}
            className="accent-sky-600"
          />
          Hide resolved
        </label>
      </div>

      {problems.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : problems.isError ? (
        <ErrorState
          message={problems.error instanceof ApiError ? problems.error.message : 'Request failed.'}
          onRetry={() => void problems.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState message="No problems match the current filters." />
      ) : (
        <ProblemsTable problems={rows} />
      )}
    </section>
  );
}
