// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { ITEM_STATE_NOTSUPPORTED } from '@/shared/api/zabbix-enums';
import { useI18n } from '@/shared/lib/i18n';
import { formatAge, formatTimestamp } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { LatestItem } from './api';
import { ExecuteNowButton } from './execute-now-button';
import {
  formatChange,
  formatInterval,
  formatItemValue,
  formatStoragePeriod,
  isNumeric,
} from './values';

function Muted({ children }: { children: string }) {
  return <span className="text-slate-400 dark:text-slate-500">{children}</span>;
}

export function LatestDataTable({ items }: { items: LatestItem[] }) {
  const { t } = useI18n();

  return (
    <Table>
      <THead>
        <tr>
          <TH>{t('latest.colHost')}</TH>
          <TH>{t('latest.colName')}</TH>
          <TH>{t('latest.colLastCheck')}</TH>
          <TH>{t('latest.colLastValue')}</TH>
          <TH>{t('latest.colChange')}</TH>
          <TH>{t('latest.colInterval')}</TH>
          <TH>{t('latest.colHistory')}</TH>
          <TH>{t('latest.colTrends')}</TH>
          <TH>{t('latest.colTags')}</TH>
          <TH>{t('latest.colState')}</TH>
          <TH className="w-12">
            <span className="sr-only">{t('latest.colActions')}</span>
          </TH>
        </tr>
      </THead>
      <TBody>
        {items.map((item) => {
          const lastValue = formatItemValue(item, t('latest.binaryValue'));
          const change = formatChange(item);

          return (
            <TR key={item.itemid}>
              <TD className="whitespace-nowrap">
                {item.hosts.map((host) => host.name).join(', ')}
              </TD>
              <TD className="max-w-xs">
                <div
                  className="truncate font-medium text-slate-900 dark:text-slate-100"
                  title={item.name}
                >
                  {isNumeric(item) ? (
                    <Link
                      to="/graphs/$itemid"
                      params={{ itemid: item.itemid }}
                      className="hover:text-sky-600 hover:underline dark:hover:text-sky-400"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    item.name
                  )}
                </div>
                <div
                  className="truncate text-xs text-slate-400 dark:text-slate-500"
                  title={item.key_}
                >
                  {item.key_}
                </div>
              </TD>
              <TD className="whitespace-nowrap">
                {item.lastclock > 0 ? (
                  <span title={formatTimestamp(item.lastclock)}>{formatAge(item.lastclock)}</span>
                ) : (
                  <Muted>—</Muted>
                )}
              </TD>
              <TD className="max-w-xs">
                {lastValue !== '' ? (
                  <div className="truncate" title={lastValue}>
                    {lastValue}
                  </div>
                ) : (
                  <Muted>—</Muted>
                )}
              </TD>
              <TD className="whitespace-nowrap">{change !== '' ? change : <Muted>—</Muted>}</TD>
              <TD className="whitespace-nowrap">{formatInterval(item)}</TD>
              <TD className="whitespace-nowrap">{formatStoragePeriod(item.history)}</TD>
              <TD className="whitespace-nowrap">{formatStoragePeriod(item.trends)}</TD>
              <TD>
                <div className="flex max-w-xs flex-wrap gap-1">
                  {item.tags.map((tag) => (
                    <Badge key={`${tag.tag}:${tag.value}`}>
                      {tag.value !== '' ? `${tag.tag}: ${tag.value}` : tag.tag}
                    </Badge>
                  ))}
                </div>
              </TD>
              <TD>
                {item.state === ITEM_STATE_NOTSUPPORTED ? (
                  <div className="max-w-xs">
                    <Badge variant="warning">{t('latest.stateNotSupported')}</Badge>
                    {item.error !== '' && (
                      <div
                        className="mt-1 truncate text-xs text-red-600 dark:text-red-400"
                        title={item.error}
                      >
                        {item.error}
                      </div>
                    )}
                  </div>
                ) : (
                  <Badge variant="success">{t('latest.stateNormal')}</Badge>
                )}
              </TD>
              <TD className="align-top">
                <ExecuteNowButton item={item} />
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
