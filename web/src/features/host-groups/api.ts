// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { rpcCall } from '@/shared/api/rpc';

// selectHosts: 'count' yields the host counter in the `hosts` field (CHostGroup::addRelatedObjects).
const hostGroupSchema = z.object({
  groupid: z.string(),
  name: z.string(),
  hosts: z.coerce.number(),
});

export type HostGroup = z.infer<typeof hostGroupSchema>;

const SEARCH_LIMIT = 1000;

export async function fetchHostGroups(search: string): Promise<HostGroup[]> {
  const result = await rpcCall<unknown>('hostgroup.get', {
    output: ['groupid', 'name'],
    selectHosts: 'count',
    ...(search !== '' ? { search: { name: search } } : {}),
    sortfield: ['name'],
    sortorder: 'ASC',
    limit: SEARCH_LIMIT,
  });

  return z.array(hostGroupSchema).parse(result);
}
