// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/rpc';
import { ITEM_STATE_NORMAL, ITEM_STATE_NOTSUPPORTED } from '@/shared/api/zabbix-enums';
import { useI18n, type MessageKey } from '@/shared/lib/i18n';
import { formatTimestamp } from '@/shared/lib/time';
import { Search } from '@/shared/ui/icons';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchLatestData, STATE_ALL, type LatestDataFilter } from './api';
import { LatestDataTable } from './latest-data-table';
import { SubfiltersPanel } from './subfilters-panel';
import {
  applySubfilters,
  buildSubfilterOptions,
  EMPTY_SUBFILTER,
  type SubfilterSelection,
} from './subfilters';

const REFRESH_INTERVAL_MS = 30_000;
const PAGE_SIZE = 100;

const STATE_OPTIONS: { value: number; labelKey: MessageKey }[] = [
  { value: STATE_ALL, labelKey: 'latest.stateAll' },
  { value: ITEM_STATE_NORMAL, labelKey: 'latest.stateNormal' },
  { value: ITEM_STATE_NOTSUPPORTED, labelKey: 'latest.stateNotSupported' },
];

export function LatestDataPage() {
  const { t } = useI18n();
  const [hostInput, setHostInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [filter, setFilter] = useState<LatestDataFilter>({ host: '', name: '', state: STATE_ALL });
  const [subfilter, setSubfilter] = useState<SubfilterSelection>(EMPTY_SUBFILTER);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const items = useQuery({
    queryKey: ['latest-data', filter],
    queryFn: () => fetchLatestData(filter),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const options = useMemo(
    () => buildSubfilterOptions(items.data ?? [], subfilter),
    [items.data, subfilter],
  );
  const matching = useMemo(
    () => applySubfilters(items.data ?? [], subfilter),
    [items.data, subfilter],
  );
  const rows = matching.slice(0, visibleCount);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFilter((current) => ({ ...current, host: hostInput.trim(), name: nameInput.trim() }));
    setSubfilter(EMPTY_SUBFILTER);
    setVisibleCount(PAGE_SIZE);
  }

  function changeSubfilter(next: SubfilterSelection): void {
    setSubfilter(next);
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{t('latest.title')}</h1>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {items.isFetching && <Spinner className="size-4" />}
          {items.dataUpdatedAt > 0 && (
            <span>
              {t('common.updated', { time: formatTimestamp(items.dataUpdatedAt / 1000) })}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <Input
          placeholder={t('latest.hostPlaceholder')}
          value={hostInput}
          onChange={(event) => setHostInput(event.target.value)}
          aria-label={t('latest.hostAria')}
          className="max-w-48"
        />
        <Input
          placeholder={t('latest.namePlaceholder')}
          value={nameInput}
          onChange={(event) => setNameInput(event.target.value)}
          aria-label={t('latest.nameAria')}
          className="max-w-64"
        />
        <select
          value={filter.state}
          onChange={(event) => {
            setFilter((current) => ({ ...current, state: Number(event.target.value) }));
            setSubfilter((current) => ({ ...current, states: [] }));
            setVisibleCount(PAGE_SIZE);
          }}
          aria-label={t('latest.stateAria')}
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {STATE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          {t('common.search')}
        </Button>
      </form>

      {items.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.isError ? (
        <ErrorState
          message={
            items.error instanceof ApiError ? items.error.message : t('common.requestFailed')
          }
          onRetry={() => void items.refetch()}
        />
      ) : items.data.length === 0 ? (
        <EmptyState message={t('latest.empty')} />
      ) : (
        <>
          <SubfiltersPanel
            options={options}
            selection={subfilter}
            showStates={filter.state === STATE_ALL}
            onChange={changeSubfilter}
          />
          {rows.length === 0 ? (
            <EmptyState message={t('latest.empty')} />
          ) : (
            <>
              <LatestDataTable items={rows} />
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t('common.showingOf', { shown: rows.length, total: matching.length })}</span>
                {matching.length > rows.length && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  >
                    {t('common.showMore')}
                  </Button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
