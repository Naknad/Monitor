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
    r_eventid: z.string(),
    acknowledged: z.coerce.number().transform((value) => value === 1),
    hosts: z.array(z.object({ hostid: z.string(), name: z.string() })).default([]),
  })
  .transform((problem) => ({ ...problem, resolved: problem.r_eventid !== '0' }));

export type Problem = z.infer<typeof problemSchema> & { recoveryClock?: number };

const OUTPUT_FIELDS = ['eventid', 'name', 'severity', 'clock', 'r_eventid', 'acknowledged'];

const PAGE_SIZE = 100;

// event.get rather than problem.get: only event.get resolves hosts in one call
// (selectHosts); problem.get has no host selection in the 8.0 contract.
// Recovery clocks need a follow-up call: event.get output carries no r_clock.
export async function fetchProblems(severities: Severity[]): Promise<Problem[]> {
  const result = await rpcCall<unknown>('event.get', {
    source: EVENT_SOURCE_TRIGGERS,
    object: EVENT_OBJECT_TRIGGER,
    value: EVENT_VALUE_PROBLEM,
    output: OUTPUT_FIELDS,
    selectHosts: ['hostid', 'name'],
    sortfield: ['clock', 'eventid'],
    sortorder: 'DESC',
    limit: PAGE_SIZE,
    ...(severities.length > 0 ? { severities } : {}),
  });

  const problems: Problem[] = z.array(problemSchema).parse(result);
  const recoveryIds = problems.filter((problem) => problem.resolved).map((p) => p.r_eventid);

  if (recoveryIds.length === 0) {
    return problems;
  }

  const recoveries = z
    .array(z.object({ eventid: z.string(), clock: z.coerce.number() }))
    .parse(
      await rpcCall<unknown>('event.get', { eventids: recoveryIds, output: ['eventid', 'clock'] }),
    );
  const recoveryClocks = new Map(recoveries.map((recovery) => [recovery.eventid, recovery.clock]));

  return problems.map((problem) => ({
    ...problem,
    recoveryClock: problem.resolved ? recoveryClocks.get(problem.r_eventid) : undefined,
  }));
}
