// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { fetchLatestData, STATE_ALL } from './api';

vi.mock('@/shared/api/rpc', () => ({ rpcCall: vi.fn() }));

const rpcMock = vi.mocked(rpcCall);

const RAW_ITEM = {
  itemid: '300',
  hostid: '1',
  name: 'CPU load',
  name_resolved: 'CPU load',
  key_: 'system.cpu.load',
  type: '0',
  delay: '1m',
  history: '90d',
  trends: '365d',
  value_type: '0',
  units: '',
  state: '0',
  error: '',
  lastclock: '1000',
  lastvalue: '1.5',
  prevvalue: '1.0',
  hosts: [{ hostid: '1', name: 'demo-app' }],
  tags: [{ tag: 'scope', value: 'cpu' }],
  valuemap: [],
};

const NO_FILTER = { host: '', name: '', state: STATE_ALL };

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchLatestData', () => {
  it('fetches active items in a single item.get call without a host filter', async () => {
    rpcMock.mockResolvedValueOnce([RAW_ITEM]);

    const items = await fetchLatestData(NO_FILTER);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock.mock.calls[0]?.[0]).toBe('item.get');
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      webitems: true,
      filter: { status: [0] },
      sortfield: ['name'],
      sortorder: 'ASC',
    });
    expect(items[0]).toMatchObject({
      itemid: '300',
      name: 'CPU load',
      lastclock: 1000,
      lastvalue: '1.5',
      mappings: [],
    });
  });

  it('resolves hostids through host.get when a host filter is set', async () => {
    rpcMock.mockResolvedValueOnce([{ hostid: '1' }]).mockResolvedValueOnce([RAW_ITEM]);

    await fetchLatestData({ ...NO_FILTER, host: 'demo' });

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[0]?.[0]).toBe('host.get');
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({ search: { name: 'demo' } });
    expect(rpcMock.mock.calls[1]?.[1]).toMatchObject({ hostids: ['1'] });
  });

  it('returns no items without calling item.get when no host matches', async () => {
    rpcMock.mockResolvedValueOnce([]);

    const items = await fetchLatestData({ ...NO_FILTER, host: 'missing' });

    expect(items).toEqual([]);
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('passes the state filter and name search only when set', async () => {
    rpcMock.mockResolvedValue([]);

    await fetchLatestData({ host: '', name: 'cpu', state: 1 });
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      filter: { status: [0], state: 1 },
      search: { name_resolved: 'cpu' },
    });

    await fetchLatestData(NO_FILTER);
    const params = rpcMock.mock.calls[1]?.[1] as Record<string, unknown>;
    expect(params.filter).toEqual({ status: [0] });
    expect(params).not.toHaveProperty('search');
    expect(params).not.toHaveProperty('hostids');
  });

  it('falls back to the raw name when the resolved name is empty', async () => {
    rpcMock.mockResolvedValueOnce([{ ...RAW_ITEM, name_resolved: '' }]);

    const items = await fetchLatestData(NO_FILTER);

    expect(items[0]?.name).toBe('CPU load');
  });

  it('parses value map mappings when present', async () => {
    rpcMock.mockResolvedValueOnce([
      {
        ...RAW_ITEM,
        value_type: '3',
        valuemap: { mappings: [{ type: '0', value: '0', newvalue: 'Down' }] },
      },
    ]);

    const items = await fetchLatestData(NO_FILTER);

    expect(items[0]?.mappings).toEqual([{ type: 0, value: '0', newvalue: 'Down' }]);
  });
});
