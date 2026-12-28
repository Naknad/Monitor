// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ApiError } from '@/shared/api/rpc';
import { useI18n } from '@/shared/lib/i18n';
import { useTheme } from '@/shared/lib/theme';
import { formatTimestamp } from '@/shared/lib/time';
import { ArrowLeft } from '@/shared/ui/icons';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchGraphData } from './api';
import { GraphChart } from './graph-chart';
import { DEFAULT_PRESET_ID, presetById, TIME_RANGE_PRESETS } from './time-range';

const REFRESH_INTERVAL_MS = 30_000;

export function GraphPage() {
  const { t } = useI18n();
  const { itemid } = useParams({ from: '/_app/graphs/$itemid' });
  const [presetId, setPresetId] = useState(DEFAULT_PRESET_ID);
  const theme = useTheme();
  const preset = presetById(presetId);

  const graph = useQuery({
    queryKey: ['graph', itemid, presetId],
    queryFn: async () => {
      const till = Math.floor(Date.now() / 1000);
      const from = till - preset.seconds;
      return { from, till, series: await fetchGraphData(itemid, from, till) };
    },
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  return (
    <section className="space-y-4">
      <Link
        to="/latest-data"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('latest.title')}
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">
          {graph.data?.series.item.name ?? t('graphs.title')}
        </h1>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          {t('graphs.timeRange')}
          <select
            value={presetId}
            onChange={(event) => setPresetId(event.target.value)}
            aria-label={t('graphs.timeRange')}
            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {TIME_RANGE_PRESETS.map((option) => (
              <option key={option.id} value={option.id}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {graph.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : graph.isError ? (
        <ErrorState
          message={
            graph.error instanceof ApiError ? graph.error.message : t('common.requestFailed')
          }
          onRetry={() => void graph.refetch()}
        />
      ) : graph.data.series.points.length === 0 ? (
        <EmptyState message={t('graphs.empty')} />
      ) : (
        <>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {graph.data.series.item.hosts.map((host) => host.name).join(', ')} ·{' '}
            {formatTimestamp(graph.data.from)} – {formatTimestamp(graph.data.till)} ·{' '}
            {graph.data.series.source === 'history'
              ? t('graphs.rawHistory')
              : t('graphs.hourlyTrends')}
          </p>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <GraphChart data={graph.data.series} theme={theme} />
          </div>
        </>
      )}
    </section>
  );
}
