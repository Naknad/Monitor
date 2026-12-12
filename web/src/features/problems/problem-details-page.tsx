// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ApiError } from '@/shared/api/rpc';
import { SEVERITIES, severityLabel, type Severity } from '@/shared/api/severity';
import {
  PROBLEM_UPDATE_ACKNOWLEDGE,
  PROBLEM_UPDATE_CLOSE,
  PROBLEM_UPDATE_MESSAGE,
  PROBLEM_UPDATE_SEVERITY,
  PROBLEM_UPDATE_UNACKNOWLEDGE,
} from '@/shared/api/zabbix-enums';
import { formatAge, formatTimestamp } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ArrowLeft } from '@/shared/ui/icons';
import { SeverityBadge } from '@/shared/ui/severity-badge';
import { Spinner } from '@/shared/ui/spinner';
import { ErrorState } from '@/shared/ui/states';
import {
  acknowledgeProblem,
  fetchProblemDetails,
  type AcknowledgeInput,
  type ProblemAcknowledge,
} from './api';

function acknowledgeActions(entry: ProblemAcknowledge): string[] {
  const labels: string[] = [];
  if (entry.action & PROBLEM_UPDATE_CLOSE) {
    labels.push('Closed');
  }
  if (entry.action & PROBLEM_UPDATE_ACKNOWLEDGE) {
    labels.push('Acknowledged');
  }
  if (entry.action & PROBLEM_UPDATE_UNACKNOWLEDGE) {
    labels.push('Unacknowledged');
  }
  if (entry.action & PROBLEM_UPDATE_SEVERITY) {
    labels.push(`Severity: ${severityLabel(entry.old_severity)} → ${severityLabel(entry.new_severity)}`);
  }
  if (entry.action & PROBLEM_UPDATE_MESSAGE) {
    labels.push('Message');
  }
  return labels;
}

function acknowledgeAuthor(entry: ProblemAcknowledge): string {
  const fullName = [entry.name, entry.surname].filter(Boolean).join(' ');
  return fullName !== '' ? fullName : entry.username;
}

export function ProblemDetailsPage() {
  const { eventid } = useParams({ from: '/_app/problems/$eventid' });
  const queryClient = useQueryClient();

  const details = useQuery({
    queryKey: ['problem', eventid],
    queryFn: () => fetchProblemDetails(eventid),
  });

  const [message, setMessage] = useState('');
  const [desiredSeverity, setDesiredSeverity] = useState<Severity | null>(null);
  const [desiredAcknowledged, setDesiredAcknowledged] = useState<boolean | null>(null);
  const [close, setClose] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = useMutation({
    mutationFn: acknowledgeProblem,
    onSuccess: () => {
      setMessage('');
      setDesiredSeverity(null);
      setDesiredAcknowledged(null);
      setClose(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['problem', eventid] });
      void queryClient.invalidateQueries({ queryKey: ['problems'] });
    },
    onError: (cause) => {
      setError(cause instanceof ApiError ? cause.message : 'Request failed.');
    },
  });

  if (details.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (details.isError) {
    return (
      <ErrorState
        message={details.error instanceof ApiError ? details.error.message : 'Request failed.'}
        onRetry={() => void details.refetch()}
      />
    );
  }

  const problem = details.data;
  const acknowledged = desiredAcknowledged ?? problem.acknowledged;
  const severity = desiredSeverity ?? problem.severity;
  const canClose = problem.relatedObject?.manual_close === 1 && !problem.resolved;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const input: AcknowledgeInput = {
      eventid,
      acknowledged: problem.acknowledged,
      desiredAcknowledged: acknowledged,
      severity: problem.severity,
      desiredSeverity: severity,
      message,
      close,
    };
    update.mutate(input);
  }

  return (
    <section className="max-w-4xl space-y-4">
      <Link
        to="/problems"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Problems
      </Link>

      <div className="space-y-2">
        <h1 className="text-lg font-semibold">{problem.name}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={problem.severity} />
          {problem.resolved ? (
            <Badge variant="success">Resolved</Badge>
          ) : (
            <Badge variant="danger">Problem</Badge>
          )}
          {problem.acknowledged && <Badge variant="warning">Acknowledged</Badge>}
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {problem.hosts.map((host) => host.name).join(', ')} · {formatTimestamp(problem.clock)} ·{' '}
          {problem.resolved ? 'resolved' : 'age'}{' '}
          {problem.resolved ? '' : formatAge(problem.clock)}
          {problem.opdata !== '' && ` · ${problem.opdata}`}
        </p>
        {problem.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {problem.tags.map((tag) => (
              <Badge key={`${tag.tag}:${tag.value}`}>
                {tag.tag}
                {tag.value !== '' && `: ${tag.value}`}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>Message</span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            placeholder="Optional comment visible in the problem history"
          />
        </label>

        <div className="flex flex-wrap items-end gap-4">
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>Severity</span>
            <select
              value={severity}
              onChange={(event) => setDesiredSeverity(Number(event.target.value) as Severity)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {SEVERITIES.map((value) => (
                <option key={value} value={value}>
                  {severityLabel(value)}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 pb-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setDesiredAcknowledged(event.target.checked)}
              className="accent-sky-600"
            />
            Acknowledged
          </label>

          <label className="inline-flex items-center gap-1.5 pb-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={close}
              disabled={!canClose}
              onChange={(event) => setClose(event.target.checked)}
              className="accent-sky-600"
            />
            Close problem
          </label>

          <Button type="submit" disabled={update.isPending} className="ml-auto">
            {update.isPending && <Spinner className="size-4 text-white" />}
            Update problem
          </Button>
        </div>

        {!canClose && (
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Closing is unavailable: the trigger does not allow manual close or the problem is
            already resolved.
          </p>
        )}
        {error !== null && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          History
        </h2>
        {problem.acknowledges.length === 0 ? (
          <p className="text-sm text-slate-400 dark:text-slate-500">No actions yet.</p>
        ) : (
          <ul className="space-y-2">
            {problem.acknowledges.map((entry) => (
              <li
                key={entry.acknowledgeid}
                className="rounded-lg border border-slate-200 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {acknowledgeAuthor(entry)}
                  </span>
                  <span>{formatTimestamp(entry.clock)}</span>
                  {acknowledgeActions(entry).map((label) => (
                    <Badge key={label}>{label}</Badge>
                  ))}
                </div>
                {entry.message !== '' && (
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                    {entry.message}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}