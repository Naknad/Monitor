// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { ApiError, rpcCall } from '@/shared/api/rpc';
import type { Severity } from '@/shared/api/severity';
import {
  EVENT_OBJECT_TRIGGER,
  EVENT_SOURCE_TRIGGERS,
  EVENT_VALUE_PROBLEM,
  PROBLEM_UPDATE_ACKNOWLEDGE,
  PROBLEM_UPDATE_CLOSE,
  PROBLEM_UPDATE_MESSAGE,
  PROBLEM_UPDATE_SEVERITY,
  PROBLEM_UPDATE_UNACKNOWLEDGE,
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

const acknowledgeSchema = z.object({
  acknowledgeid: z.string(),
  userid: z.string(),
  clock: z.coerce.number(),
  message: z.string(),
  action: z.coerce.number(),
  old_severity: z.coerce.number(),
  new_severity: z.coerce.number(),
  username: z.string(),
  name: z.string(),
  surname: z.string(),
});

export type ProblemAcknowledge = z.infer<typeof acknowledgeSchema>;

const problemDetailsSchema = z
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
    opdata: z.string(),
    hosts: z.array(z.object({ hostid: z.string(), name: z.string() })).default([]),
    tags: z.array(z.object({ tag: z.string(), value: z.string() })).default([]),
    acknowledges: z.array(acknowledgeSchema).default([]),
    relatedObject: z
      .object({
        triggerid: z.string(),
        description: z.string(),
        manual_close: z.coerce.number(),
      })
      .optional(),
  })
  .transform((problem) => ({ ...problem, resolved: problem.r_eventid !== '0' }));

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export async function fetchProblemDetails(eventid: string): Promise<ProblemDetails> {
  const result = await rpcCall<unknown>('event.get', {
    eventids: [eventid],
    value: EVENT_VALUE_PROBLEM,
    output: [...OUTPUT_FIELDS, 'opdata'],
    selectHosts: ['hostid', 'name'],
    selectTags: ['tag', 'value'],
    selectAcknowledges: 'extend',
    selectRelatedObject: ['triggerid', 'description', 'manual_close'],
  });

  const [details] = z.array(problemDetailsSchema).parse(result);
  if (details === undefined) {
    throw new ApiError(-32500, 'Problem not found.');
  }

  return details;
}

export interface AcknowledgeInput {
  eventid: string;
  acknowledged: boolean;
  desiredAcknowledged: boolean;
  severity: Severity;
  desiredSeverity: Severity;
  message: string;
  close: boolean;
}

// event.acknowledge rejects an empty action bitmask, so no-op updates are skipped.
export function buildAcknowledgeAction(input: AcknowledgeInput): number {
  let action = 0;

  if (input.desiredAcknowledged !== input.acknowledged) {
    action |= input.desiredAcknowledged ? PROBLEM_UPDATE_ACKNOWLEDGE : PROBLEM_UPDATE_UNACKNOWLEDGE;
  }
  if (input.message.trim() !== '') {
    action |= PROBLEM_UPDATE_MESSAGE;
  }
  if (input.desiredSeverity !== input.severity) {
    action |= PROBLEM_UPDATE_SEVERITY;
  }
  if (input.close) {
    action |= PROBLEM_UPDATE_CLOSE;
  }

  return action;
}

export async function acknowledgeProblem(input: AcknowledgeInput): Promise<void> {
  const action = buildAcknowledgeAction(input);
  if (action === 0) {
    return;
  }

  await rpcCall<unknown>('event.acknowledge', {
    eventids: [input.eventid],
    action,
    ...(input.message.trim() !== '' ? { message: input.message } : {}),
    ...(input.desiredSeverity !== input.severity ? { severity: input.desiredSeverity } : {}),
  });
}
