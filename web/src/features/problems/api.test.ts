// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { acknowledgeProblem, buildAcknowledgeAction, fetchProblems } from './api';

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

    const problems = await fetchProblems([]);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(problems[0]).toMatchObject({ eventid: '100', resolved: false, severity: 4 });
    expect(problems[0]?.recoveryClock).toBeUndefined();
  });

  it('resolves recovery clocks through a follow-up event.get call', async () => {
    rpcMock
      .mockResolvedValueOnce([RAW_PROBLEM])
      .mockResolvedValueOnce([{ eventid: '200', clock: '1600' }]);

    const problems = await fetchProblems([]);

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[1]?.[1]).toEqual({ eventids: ['200'], output: ['eventid', 'clock'] });
    expect(problems[0]).toMatchObject({ resolved: true, recoveryClock: 1600 });
  });

  it('passes selected severities to the API and omits them when empty', async () => {
    rpcMock.mockResolvedValue([]);

    await fetchProblems([4, 5]);
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({ severities: [4, 5] });

    await fetchProblems([]);
    expect(rpcMock.mock.calls[1]?.[1]).not.toHaveProperty('severities');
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