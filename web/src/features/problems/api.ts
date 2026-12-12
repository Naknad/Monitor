// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { rpcCall } from '@/shared/api/rpc';
import type { Severity } from '@/shared/api/severity';
import {
  EVENT_OBJECT_TRIGGER,
  EVENT_SOURCE_TRIGGERS,
  EVENT_VALUE_PROBLEM,
} from '@/shared/api/zabbix-enums';

const problemSchema = z
  .object({
    eventid: z.string(),
    name: z.string(),
    severity: z.coerce
      .number()
      .int()
      .min(0)
      .max(5)
      .transform((value) => value as Severity),
    clock: z.coerce.number(),
    r_clock: z.coerce.number(),
    r_eventid: z.string(),
    acknowledged: z.coerce.number().transform((value) => value === 1),
    hosts: z.array(z.object({ hostid: z.string(), name: z.string() })).default([]),
  })
  .transform(({ r_eventid, ...problem }) => ({ ...problem, resolved: r_eventid !== '0' }));

export type Problem = z.infer<typeof problemSchema>;

const OUTPUT_FIELDS = [
  'eventid',
  'name',
  'severity',
  'clock',
  'r_clock',
  'r_eventid',
  'acknowledged',
];

const PAGE_SIZE = 100;

// event.get rather than problem.get: only event.get resolves hosts in one call
// (selectHosts); problem.get has no host selection in the 8.0 contract.
export function fetchProblems(severities: Severity[]): Promise<Problem[]> {
  return rpcCall<unknown>('event.get', {
    source: EVENT_SOURCE_TRIGGERS,
    object: EVENT_OBJECT_TRIGGER,
    value: EVENT_VALUE_PROBLEM,
    output: OUTPUT_FIELDS,
    selectHosts: ['hostid', 'name'],
    sortfield: ['clock', 'eventid'],
    sortorder: 'DESC',
    limit: PAGE_SIZE,
    ...(severities.length > 0 ? { severities } : {}),
  }).then((result) => z.array(problemSchema).parse(result));
}
