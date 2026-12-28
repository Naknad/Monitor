// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { fetchHostGroups } from './api';

vi.mock('@/shared/api/rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/rpc')>()),
  rpcCall: vi.fn(),
}));

const rpcMock = vi.mocked(rpcCall);

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchHostGroups', () => {
  it('requests host counters and parses them as numbers', async () => {
    rpcMock.mockResolvedValueOnce([{ groupid: '4', name: 'Linux servers', hosts: '2' }]);

    const groups = await fetchHostGroups('');

    expect(rpcMock.mock.calls[0]?.[0]).toBe('hostgroup.get');
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      output: ['groupid', 'name'],
      selectHosts: 'count',
      sortfield: ['name'],
    });
    expect(rpcMock.mock.calls[0]?.[1]).not.toHaveProperty('search');
    expect(groups).toEqual([{ groupid: '4', name: 'Linux servers', hosts: 2 }]);
  });

  it('passes the name search only when set', async () => {
    rpcMock.mockResolvedValueOnce([]);

    await fetchHostGroups('linux');

    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({ search: { name: 'linux' } });
  });
});
