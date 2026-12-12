// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/rpc';
import { ITEM_STATE_NORMAL, ITEM_STATE_NOTSUPPORTED } from '@/shared/api/zabbix-enums';
import { formatTimestamp } from '@/shared/lib/time';
import { Search } from '@/shared/ui/icons';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchLatestData, STATE_ALL, type LatestDataFilter } from './api';
import { LatestDataTable } from './latest-data-table';

const REFRESH_INTERVAL_MS = 30_000;

const STATE_OPTIONS = [
  { value: STATE_ALL, label: 'All states' },
  { value: ITEM_STATE_NORMAL, label: 'Normal' },
  { value: ITEM_STATE_NOTSUPPORTED, label: 'Not supported' },
];

export function LatestDataPage() {
  const [hostInput, setHostInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [filter, setFilter] = useState<LatestDataFilter>({ host: '', name: '', state: STATE_ALL });

  const items = useQuery({
    queryKey: ['latest-data', filter],
    queryFn: () => fetchLatestData(filter),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFilter((current) => ({ ...current, host: hostInput.trim(), name: nameInput.trim() }));
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Latest data</h1>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {items.isFetching && <Spinner className="size-4" />}
          {items.dataUpdatedAt > 0 && (
            <span>Updated {formatTimestamp(items.dataUpdatedAt / 1000)}</span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Host name…"
          value={hostInput}
          onChange={(event) => setHostInput(event.target.value)}
          aria-label="Filter by host name"
          className="max-w-48"
        />
        <Input
          placeholder="Item name…"
          value={nameInput}
          onChange={(event) => setNameInput(event.target.value)}
          aria-label="Filter by item name"
          className="max-w-64"
        />
        <select
          value={filter.state}
          onChange={(event) =>
            setFilter((current) => ({ ...current, state: Number(event.target.value) }))
          }
          aria-label="Filter by item state"
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {STATE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          Search
        </Button>
      </form>

      {items.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.isError ? (
        <ErrorState
          message={items.error instanceof ApiError ? items.error.message : 'Request failed.'}
          onRetry={() => void items.refetch()}
        />
      ) : items.data.length === 0 ? (
        <EmptyState message="No items match the current filters." />
      ) : (
        <LatestDataTable items={items.data} />
      )}
    </section>
  );
}
