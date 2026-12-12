// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { formatAge, formatTimestamp } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { SeverityBadge } from '@/shared/ui/severity-badge';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { Problem } from './api';

export function ProblemsTable({ problems }: { problems: Problem[] }) {
  return (
    <Table>
      <THead>
        <tr>
          <TH>Severity</TH>
          <TH>Problem</TH>
          <TH>Hosts</TH>
          <TH>Time</TH>
          <TH>Duration</TH>
          <TH>Status</TH>
          <TH>Ack</TH>
        </tr>
      </THead>
      <TBody>
        {problems.map((problem) => (
          <TR key={problem.eventid}>
            <TD>
              <SeverityBadge severity={problem.severity} />
            </TD>
            <TD
              className="max-w-md truncate font-medium text-slate-900 dark:text-slate-100"
              title={problem.name}
            >
              <Link
                to="/problems/$eventid"
                params={{ eventid: problem.eventid }}
                className="hover:underline"
              >
                {problem.name}
              </Link>
            </TD>
            <TD>{problem.hosts.map((host) => host.name).join(', ')}</TD>
            <TD className="whitespace-nowrap">{formatTimestamp(problem.clock)}</TD>
            <TD className="whitespace-nowrap">
              {problem.resolved
                ? problem.recoveryClock !== undefined
                  ? formatAge(problem.clock, problem.recoveryClock * 1000)
                  : '—'
                : formatAge(problem.clock)}
            </TD>
            <TD>
              {problem.resolved ? (
                <Badge variant="success">Resolved</Badge>
              ) : (
                <Badge variant="danger">Problem</Badge>
              )}
            </TD>
            <TD>
              {problem.acknowledged ? (
                <Badge variant="warning">Yes</Badge>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">No</span>
              )}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
