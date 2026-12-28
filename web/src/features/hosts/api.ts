// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { rpcCall } from '@/shared/api/rpc';

const hostSchema = z.object({
  hostid: z.string(),
  host: z.string(),
  name: z.string(),
  status: z.coerce.number().default(0),
  // Zabbix omits availability fields for hosts that were never polled passively;
  // default them so an active-only host still parses instead of failing the array.
  maintenance_status: z.coerce.number().default(0),
  available: z.coerce.number().default(0),
  active_available: z.coerce.number().default(0),
  hostgroups: z.array(z.object({ groupid: z.string(), name: z.string() })).default([]),
});

export type Host = z.infer<typeof hostSchema>;

const OUTPUT_FIELDS = [
  'hostid',
  'host',
  'name',
  'status',
  'maintenance_status',
  'available',
  'active_available',
];

const PAGE_SIZE = 100;

export function fetchHosts(search: string): Promise<Host[]> {
  return rpcCall<unknown>('host.get', {
    output: OUTPUT_FIELDS,
    selectHostGroups: ['groupid', 'name'],
    sortfield: ['name'],
    sortorder: 'ASC',
    limit: PAGE_SIZE,
    ...(search !== '' ? { search: { name: search } } : {}),
  }).then((result) => z.array(hostSchema).parse(result));
}
