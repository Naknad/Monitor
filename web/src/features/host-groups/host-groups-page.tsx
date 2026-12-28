// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/rpc';
import { useI18n } from '@/shared/lib/i18n';
import { Search } from '@/shared/ui/icons';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { EmptyState, ErrorState } from '@/shared/ui/states';
import { fetchHostGroups } from './api';
import { HostGroupsTable } from './host-groups-table';

export function HostGroupsPage() {
  const { t } = useI18n();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const groups = useQuery({
    queryKey: ['host-groups', search],
    queryFn: () => fetchHostGroups(search),
  });

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{t('hostgroups.title')}</h1>
        {groups.isFetching && <Spinner className="size-4" />}
      </div>

      <form onSubmit={handleSearch} className="flex max-w-sm gap-2">
        <Input
          placeholder={t('hostgroups.searchPlaceholder')}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          aria-label={t('hostgroups.searchAria')}
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          {t('common.search')}
        </Button>
      </form>

      {groups.isPending ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : groups.isError ? (
        <ErrorState
          message={
            groups.error instanceof ApiError ? groups.error.message : t('common.requestFailed')
          }
          onRetry={() => void groups.refetch()}
        />
      ) : groups.data.length === 0 ? (
        <EmptyState message={t('hostgroups.empty')} />
      ) : (
        <HostGroupsTable groups={groups.data} />
      )}
    </section>
  );
}
