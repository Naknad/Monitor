// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { ACK_STATUS_ACK, ACK_STATUS_UNACK, TAG_OPERATOR_EQUAL } from '@/shared/api/zabbix-enums';
import {
  acknowledgeProblem,
  buildAcknowledgeAction,
  DEFAULT_PROBLEMS_FILTER,
  fetchProblems,
} from './api';

vi.mock('@/shared/api/rpc', () => ({ rpcCall: vi.fn() }));

const rpcMock = vi.mocked(rpcCall);

const RAW_PROBLEM = {
  eventid: '100',
  name: 'Demo problem',
  severity: '4',
  clock: '1000',
  r_eventid: '200',
  acknowledged: '0',
  hosts: [{ hostid: '1', name: 'demo-app' }],
};

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchProblems', () => {
  it('maps active problems without a recovery lookup', async () => {
    rpcMock.mockResolvedValueOnce([{ ...RAW_PROBLEM, r_eventid: '0' }]);

    const problems = await fetchProblems(DEFAULT_PROBLEMS_FILTER);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(problems[0]).toMatchObject({ eventid: '100', resolved: false, severity: 4 });
    expect(problems[0]?.recoveryClock).toBeUndefined();
  });

  it('resolves recovery clocks through a follow-up event.get call', async () => {
    rpcMock
      .mockResolvedValueOnce([RAW_PROBLEM])
      .mockResolvedValueOnce([{ eventid: '200', clock: '1600' }]);

    const problems = await fetchProblems(DEFAULT_PROBLEMS_FILTER);

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[1]?.[1]).toEqual({ eventids: ['200'], output: ['eventid', 'clock'] });
    expect(problems[0]).toMatchObject({ resolved: true, recoveryClock: 1600 });
  });

  it('passes selected severities to the API and omits them when empty', async () => {
    rpcMock.mockResolvedValue([]);

    await fetchProblems({ ...DEFAULT_PROBLEMS_FILTER, severities: [4, 5] });
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({ severities: [4, 5] });

    await fetchProblems(DEFAULT_PROBLEMS_FILTER);
    expect(rpcMock.mock.calls[1]?.[1]).not.toHaveProperty('severities');
  });

  it('maps group, name and acknowledgement filters to event.get', async () => {
    rpcMock.mockResolvedValue([]);

    await fetchProblems({
      ...DEFAULT_PROBLEMS_FILTER,
      groupid: '5',
      name: 'cpu',
      ackStatus: ACK_STATUS_ACK,
    });
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      groupids: ['5'],
      search: { name: 'cpu' },
      acknowledged: true,
    });

    await fetchProblems({ ...DEFAULT_PROBLEMS_FILTER, ackStatus: ACK_STATUS_UNACK });
    expect(rpcMock.mock.calls[1]?.[1]).toMatchObject({ acknowledged: false });

    await fetchProblems(DEFAULT_PROBLEMS_FILTER);
    const params = rpcMock.mock.calls[2]?.[1] as Record<string, unknown>;
    expect(params).not.toHaveProperty('groupids');
    expect(params).not.toHaveProperty('search');
    expect(params).not.toHaveProperty('acknowledged');
  });

  it('resolves the host filter through host.get and stops when no host matches', async () => {
    rpcMock.mockResolvedValueOnce([{ hostid: '1' }]).mockResolvedValueOnce([]);

    await fetchProblems({ ...DEFAULT_PROBLEMS_FILTER, host: 'demo' });
    expect(rpcMock.mock.calls[0]?.[0]).toBe('host.get');
    expect(rpcMock.mock.calls[1]?.[1]).toMatchObject({ hostids: ['1'] });

    rpcMock.mockReset();
    rpcMock.mockResolvedValueOnce([]);
    const problems = await fetchProblems({ ...DEFAULT_PROBLEMS_FILTER, host: 'missing' });
    expect(problems).toEqual([]);
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('sends non-empty tag rows with evaltype and skips blank tags', async () => {
    rpcMock.mockResolvedValue([]);

    await fetchProblems({
      ...DEFAULT_PROBLEMS_FILTER,
      tags: [
        { tag: 'scope', value: 'cpu', operator: TAG_OPERATOR_EQUAL },
        { tag: '  ', value: '', operator: 0 },
      ],
      evaltype: 2,
    });

    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      tags: [{ tag: 'scope', value: 'cpu', operator: 1 }],
      evaltype: 2,
    });

    await fetchProblems(DEFAULT_PROBLEMS_FILTER);
    const params = rpcMock.mock.calls[1]?.[1] as Record<string, unknown>;
    expect(params).not.toHaveProperty('tags');
    expect(params).not.toHaveProperty('evaltype');
  });
});

describe('buildAcknowledgeAction', () => {
  const BASE = {
    eventid: '100',
    acknowledged: false,
    desiredAcknowledged: false,
    severity: 4 as const,
    desiredSeverity: 4 as const,
    message: '',
    close: false,
  };

  it('returns zero when nothing changes', () => {
    expect(buildAcknowledgeAction(BASE)).toBe(0);
  });

  it('sets acknowledge and unacknowledge flags on state flips', () => {
    expect(buildAcknowledgeAction({ ...BASE, desiredAcknowledged: true })).toBe(0x002);
    expect(
      buildAcknowledgeAction({ ...BASE, acknowledged: true, desiredAcknowledged: false }),
    ).toBe(0x010);
  });

  it('combines message, severity and close flags', () => {
    expect(
      buildAcknowledgeAction({
        ...BASE,
        desiredAcknowledged: true,
        message: '  investigating  ',
        desiredSeverity: 5,
        close: true,
      }),
    ).toBe(0x002 | 0x004 | 0x008 | 0x001);
  });

  it('ignores whitespace-only messages', () => {
    expect(buildAcknowledgeAction({ ...BASE, message: '   ' })).toBe(0);
  });
});

describe('acknowledgeProblem', () => {
  it('skips the API call for a no-op update', async () => {
    await acknowledgeProblem({
      eventid: '100',
      acknowledged: true,
      desiredAcknowledged: true,
      severity: 4,
      desiredSeverity: 4,
      message: '',
      close: false,
    });

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('sends only the fields the action flags require', async () => {
    rpcMock.mockResolvedValueOnce({ eventids: ['100'] });

    await acknowledgeProblem({
      eventid: '100',
      acknowledged: false,
      desiredAcknowledged: true,
      severity: 4,
      desiredSeverity: 4,
      message: 'on it',
      close: false,
    });

    expect(rpcMock.mock.calls[0]?.[0]).toBe('event.acknowledge');
    expect(rpcMock.mock.calls[0]?.[1]).toEqual({
      eventids: ['100'],
      action: 0x002 | 0x004,
      message: 'on it',
    });
  });
});
