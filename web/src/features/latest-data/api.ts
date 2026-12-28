// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { ApiError, rpcCall } from '@/shared/api/rpc';
import {
  HOST_STATUS_MONITORED,
  HOST_STATUS_NOT_MONITORED,
  ITEM_STATUS_ACTIVE,
  ITEM_TYPE_BROWSER,
  ITEM_TYPE_CALCULATED,
  ITEM_TYPE_DB_MONITOR,
  ITEM_TYPE_DEPENDENT,
  ITEM_TYPE_EXTERNAL,
  ITEM_TYPE_HTTPAGENT,
  ITEM_TYPE_INTERNAL,
  ITEM_TYPE_IPMI,
  ITEM_TYPE_JMX,
  ITEM_TYPE_SCRIPT,
  ITEM_TYPE_SIMPLE,
  ITEM_TYPE_SSH,
  ITEM_TYPE_SNMP,
  ITEM_TYPE_TELNET,
  ITEM_TYPE_TELEMETRY_QUERY,
  ITEM_TYPE_ZABBIX,
  TASK_TYPE_CHECK_NOW,
} from '@/shared/api/zabbix-enums';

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
    master_itemid: z.string(),
    hosts: z
      .array(z.object({ hostid: z.string(), name: z.string(), status: z.coerce.number() }))
      .default([]),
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
  'master_itemid',
];

const HOST_SEARCH_LIMIT = 100;

// Mirrors the default search_limit (GUI settings): subfilters are computed over
// the whole matching set, not just the visible page.
const SEARCH_LIMIT = 1000;

// item.get resolves lastvalue/lastclock/prevvalue from history server-side,
// so the whole table needs a single call (no per-item history.get).
export async function fetchLatestData(filter: LatestDataFilter): Promise<LatestItem[]> {
  let hostids: string[] | undefined;

  if (filter.host !== '') {
    const hosts = z.array(z.object({ hostid: z.string() })).parse(
      await rpcCall<unknown>('host.get', {
        output: ['hostid'],
        search: { name: filter.host },
        limit: HOST_SEARCH_LIMIT,
      }),
    );

    if (hosts.length === 0) {
      return [];
    }
    hostids = hosts.map((host) => host.hostid);
  }

  const result = await rpcCall<unknown>('item.get', {
    output: OUTPUT_FIELDS,
    selectHosts: ['hostid', 'name', 'status'],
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
    limit: SEARCH_LIMIT,
  });

  return z.array(latestItemSchema).parse(result);
}

// Mirrors checkNowAllowedTypes() (ui/include/items.inc.php): push-style and
// deprecated types cannot be polled on demand.
const CHECK_NOW_ALLOWED_TYPES = new Set([
  ITEM_TYPE_ZABBIX,
  ITEM_TYPE_SIMPLE,
  ITEM_TYPE_INTERNAL,
  ITEM_TYPE_EXTERNAL,
  ITEM_TYPE_DB_MONITOR,
  ITEM_TYPE_IPMI,
  ITEM_TYPE_SSH,
  ITEM_TYPE_TELNET,
  ITEM_TYPE_CALCULATED,
  ITEM_TYPE_JMX,
  ITEM_TYPE_DEPENDENT,
  ITEM_TYPE_HTTPAGENT,
  ITEM_TYPE_SNMP,
  ITEM_TYPE_SCRIPT,
  ITEM_TYPE_BROWSER,
  ITEM_TYPE_TELEMETRY_QUERY,
]);

export function isCheckNowAllowed(item: LatestItem): boolean {
  return CHECK_NOW_ALLOWED_TYPES.has(item.type);
}

const checkNowMasterSchema = z.object({
  itemid: z.string(),
  type: z.coerce.number(),
  status: z.coerce.number(),
  master_itemid: z.string(),
  hosts: z.array(z.object({ status: z.coerce.number() })).default([]),
});

// Mirrors CControllerItemExecuteNow: a dependent item executes its top-level
// master. task.create reuses an already pending check-now task server-side.
export async function executeNow(item: LatestItem): Promise<void> {
  let itemid = item.itemid;
  let type = item.type;
  let status = ITEM_STATUS_ACTIVE;
  let masterItemid = item.master_itemid;
  let hostStatus = item.hosts[0]?.status ?? HOST_STATUS_NOT_MONITORED;

  for (;;) {
    if (!CHECK_NOW_ALLOWED_TYPES.has(type)) {
      throw new ApiError(-32500, 'Cannot send request: wrong item type.');
    }
    if (status !== ITEM_STATUS_ACTIVE || hostStatus !== HOST_STATUS_MONITORED) {
      throw new ApiError(-32500, 'Cannot send request: item or its host is not monitored.');
    }
    if (type !== ITEM_TYPE_DEPENDENT) {
      break;
    }

    const [master] = z.array(checkNowMasterSchema).parse(
      await rpcCall<unknown>('item.get', {
        output: ['itemid', 'type', 'status', 'master_itemid'],
        selectHosts: ['status'],
        itemids: [masterItemid],
        webitems: true,
      }),
    );
    if (master === undefined) {
      throw new ApiError(-32500, 'Cannot send request: master item does not exist.');
    }

    itemid = master.itemid;
    type = master.type;
    status = master.status;
    masterItemid = master.master_itemid;
    hostStatus = master.hosts[0]?.status ?? HOST_STATUS_NOT_MONITORED;
  }

  await rpcCall<unknown>('task.create', [{ type: TASK_TYPE_CHECK_NOW, request: { itemid } }]);
}
