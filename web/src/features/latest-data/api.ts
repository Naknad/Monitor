// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { rpcCall } from '@/shared/api/rpc';
import { ITEM_STATUS_ACTIVE } from '@/shared/api/zabbix-enums';

const valueMapMappingSchema = z.object({
  type: z.coerce.number(),
  value: z.string(),
  newvalue: z.string(),
});

// selectValueMap yields [] for items without a value map, {mappings} otherwise.
const valueMapSchema = z
  .union([z.object({ mappings: z.array(valueMapMappingSchema).default([]) }), z.array(z.never())])
  .optional()
  .transform((valueMap) =>
    valueMap !== undefined && !Array.isArray(valueMap) ? valueMap.mappings : [],
  );

const latestItemSchema = z
  .object({
    itemid: z.string(),
    hostid: z.string(),
    name: z.string(),
    name_resolved: z.string(),
    key_: z.string(),
    type: z.coerce.number(),
    delay: z.string(),
    history: z.string(),
    trends: z.string(),
    value_type: z.coerce.number(),
    units: z.string(),
    state: z.coerce.number(),
    error: z.string(),
    lastclock: z.coerce.number(),
    lastvalue: z.string(),
    prevvalue: z.string(),
    hosts: z.array(z.object({ hostid: z.string(), name: z.string() })).default([]),
    tags: z.array(z.object({ tag: z.string(), value: z.string() })).default([]),
    valuemap: valueMapSchema,
  })
  .transform(({ name_resolved, valuemap, ...item }) => ({
    ...item,
    // item_rtname can lag behind freshly created items; fall back to the raw name.
    name: name_resolved !== '' ? name_resolved : item.name,
    mappings: valuemap,
  }));

export type LatestItem = z.infer<typeof latestItemSchema>;

export interface LatestDataFilter {
  host: string;
  name: string;
  state: number;
}

export const STATE_ALL = -1;

const OUTPUT_FIELDS = [
  'itemid',
  'hostid',
  'name',
  'name_resolved',
  'key_',
  'type',
  'delay',
  'history',
  'trends',
  'value_type',
  'units',
  'state',
  'error',
  'lastclock',
  'lastvalue',
  'prevvalue',
];

const PAGE_SIZE = 100;

// item.get resolves lastvalue/lastclock/prevvalue from history server-side,
// so the whole table needs a single call (no per-item history.get).
export async function fetchLatestData(filter: LatestDataFilter): Promise<LatestItem[]> {
  let hostids: string[] | undefined;

  if (filter.host !== '') {
    const hosts = z.array(z.object({ hostid: z.string() })).parse(
      await rpcCall<unknown>('host.get', {
        output: ['hostid'],
        search: { name: filter.host },
        limit: PAGE_SIZE,
      }),
    );

    if (hosts.length === 0) {
      return [];
    }
    hostids = hosts.map((host) => host.hostid);
  }

  const result = await rpcCall<unknown>('item.get', {
    output: OUTPUT_FIELDS,
    selectHosts: ['hostid', 'name'],
    selectTags: ['tag', 'value'],
    selectValueMap: ['mappings'],
    webitems: true,
    filter: {
      status: [ITEM_STATUS_ACTIVE],
      ...(filter.state !== STATE_ALL ? { state: filter.state } : {}),
    },
    ...(filter.name !== '' ? { search: { name_resolved: filter.name } } : {}),
    ...(hostids !== undefined ? { hostids } : {}),
    sortfield: ['name'],
    sortorder: 'ASC',
    limit: PAGE_SIZE,
  });

  return z.array(latestItemSchema).parse(result);
}
