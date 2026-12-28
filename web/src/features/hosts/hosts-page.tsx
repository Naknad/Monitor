// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from '@/shared/ui/icons';
import { ApiError } from '@/shared/api/rpc';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchHosts } from './api';
import { HostsTable } from './hosts-table';

const REFRESH_INTERVAL_MS = 30_000;

export function HostsPage() {
  const { t } = useI18n();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const hosts = useQuery({
    queryKey: ['hosts', search],
    queryFn: () => fetchHosts(search),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{t('hosts.title')}</h1>
        {hosts.isFetching && <Spinner className="size-4" />}
      </div>

      <form onSubmit={handleSearch} className="flex max-w-sm gap-2">
        <Input
          placeholder={t('hosts.searchPlaceholder')}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          aria-label={t('hosts.searchAria')}
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          {t('common.search')}
        </Button>
      </form>

      {hosts.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : hosts.isError ? (
        <ErrorState
          message={
            hosts.error instanceof ApiError ? hosts.error.message : t('common.requestFailed')
          }
          onRetry={() => void hosts.refetch()}
        />
      ) : hosts.data.length === 0 ? (
        <EmptyState message={t('hosts.empty')} />
      ) : (
        <HostsTable hosts={hosts.data} />
      )}
    </section>
  );
}
