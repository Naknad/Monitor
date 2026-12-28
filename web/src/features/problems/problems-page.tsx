// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/rpc';
import {
  SEVERITIES,
  SEVERITY_COLORS,
  SEVERITY_MESSAGE_KEYS,
  type Severity,
} from '@/shared/api/severity';
import { cn } from '@/shared/lib/cn';
import { useI18n } from '@/shared/lib/i18n';
import { formatTimestamp } from '@/shared/lib/time';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import {
  DEFAULT_PROBLEMS_FILTER,
  fetchProblemGroupOptions,
  fetchProblems,
  type ProblemsFilter,
} from './api';
import { ProblemsFilterForm } from './problems-filter';
import { ProblemsTable } from './problems-table';

const REFRESH_INTERVAL_MS = 30_000;

function toggleSeverity(severities: Severity[], severity: Severity): Severity[] {
  return severities.includes(severity)
    ? severities.filter((value) => value !== severity)
    : [...severities, severity];
}

export function ProblemsPage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<ProblemsFilter>(DEFAULT_PROBLEMS_FILTER);
  const [draft, setDraft] = useState<ProblemsFilter>(DEFAULT_PROBLEMS_FILTER);
  const [hideResolved, setHideResolved] = useState(false);

  const problems = useQuery({
    queryKey: ['problems', filter],
    queryFn: () => fetchProblems(filter),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const groups = useQuery({
    queryKey: ['problem-group-options'],
    queryFn: fetchProblemGroupOptions,
    staleTime: 5 * 60_000,
  });

  const rows = (problems.data ?? []).filter((problem) => !hideResolved || !problem.resolved);

  function handleSeverityChip(severity: Severity): void {
    setFilter((current) => ({
      ...current,
      severities: toggleSeverity(current.severities, severity),
    }));
    setDraft((current) => ({
      ...current,
      severities: toggleSeverity(current.severities, severity),
    }));
  }

  function handleReset(): void {
    setFilter(DEFAULT_PROBLEMS_FILTER);
    setDraft(DEFAULT_PROBLEMS_FILTER);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{t('problems.title')}</h1>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {problems.isFetching && <Spinner className="size-4" />}
          {problems.dataUpdatedAt > 0 && (
            <span>
              {t('common.updated', { time: formatTimestamp(problems.dataUpdatedAt / 1000) })}
            </span>
          )}
        </div>
      </div>

      <ProblemsFilterForm
        draft={draft}
        groups={groups.data ?? []}
        onChange={setDraft}
        onApply={() => setFilter(draft)}
        onReset={handleReset}
      />

      <div className="flex flex-wrap items-center gap-2">
        {SEVERITIES.map((severity) => (
          <button
            key={severity}
            type="button"
            aria-pressed={filter.severities.includes(severity)}
            onClick={() => handleSeverityChip(severity)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
              filter.severities.includes(severity)
                ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
            )}
          >
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: SEVERITY_COLORS[severity] }}
              aria-hidden
            />
            {t(SEVERITY_MESSAGE_KEYS[severity])}
          </button>
        ))}

        <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={hideResolved}
            onChange={(event) => setHideResolved(event.target.checked)}
            className="accent-sky-600"
          />
          {t('problems.hideResolved')}
        </label>
      </div>

      {problems.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : problems.isError ? (
        <ErrorState
          message={
            problems.error instanceof ApiError ? problems.error.message : t('common.requestFailed')
          }
          onRetry={() => void problems.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState message={t('problems.empty')} />
      ) : (
        <ProblemsTable problems={rows} />
      )}
    </section>
  );
}
