// SPDX-License-Identifier: AGPL-3.0-only
import { ITEM_STATE_NOTSUPPORTED } from '@/shared/api/zabbix-enums';
import { formatAge, formatTimestamp } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { LatestItem } from './api';
import { formatChange, formatInterval, formatItemValue, formatStoragePeriod } from './values';

function Muted({ children }: { children: string }) {
  return <span className="text-slate-400 dark:text-slate-500">{children}</span>;
}

export function LatestDataTable({ items }: { items: LatestItem[] }) {
  return (
    <Table>
      <THead>
        <tr>
          <TH>Host</TH>
          <TH>Name</TH>
          <TH>Last check</TH>
          <TH>Last value</TH>
          <TH>Change</TH>
          <TH>Interval</TH>
          <TH>History</TH>
          <TH>Trends</TH>
          <TH>Tags</TH>
          <TH>State</TH>
        </tr>
      </THead>
      <TBody>
        {items.map((item) => {
          const lastValue = formatItemValue(item);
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
                  {item.name}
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
                    <Badge variant="warning">Not supported</Badge>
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
                  <Badge variant="success">Normal</Badge>
                )}
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
