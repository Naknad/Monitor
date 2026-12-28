// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { executeNow, fetchLatestData, isCheckNowAllowed, STATE_ALL, type LatestItem } from './api';

vi.mock('@/shared/api/rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/rpc')>()),
  rpcCall: vi.fn(),
}));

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
  master_itemid: '0',
  hosts: [{ hostid: '1', name: 'demo-app', status: '0' }],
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
      selectHosts: ['hostid', 'name', 'status'],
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

const ITEM: LatestItem = {
  itemid: '300',
  hostid: '1',
  name: 'CPU load',
  key_: 'system.cpu.load',
  type: 0,
  delay: '1m',
  history: '90d',
  trends: '365d',
  value_type: 0,
  units: '',
  state: 0,
  error: '',
  lastclock: 1000,
  lastvalue: '1.5',
  prevvalue: '1.0',
  master_itemid: '0',
  hosts: [{ hostid: '1', name: 'demo-app', status: 0 }],
  tags: [{ tag: 'scope', value: 'cpu' }],
  mappings: [],
};

const MASTER = {
  itemid: '200',
  type: '0',
  status: '0',
  master_itemid: '0',
  hosts: [{ status: '0' }],
};

describe('isCheckNowAllowed', () => {
  it('allows polling types and dependent items, rejects push types', () => {
    expect(isCheckNowAllowed(ITEM)).toBe(true);
    expect(isCheckNowAllowed({ ...ITEM, type: 18 })).toBe(true);
    expect(isCheckNowAllowed({ ...ITEM, type: 2 })).toBe(false);
    expect(isCheckNowAllowed({ ...ITEM, type: 7 })).toBe(false);
    expect(isCheckNowAllowed({ ...ITEM, type: 17 })).toBe(false);
  });
});

describe('executeNow', () => {
  it('creates a check-now task for a regular item', async () => {
    rpcMock.mockResolvedValueOnce({ taskids: ['1'] });

    await executeNow(ITEM);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock.mock.calls[0]?.[0]).toBe('task.create');
    expect(rpcMock.mock.calls[0]?.[1]).toEqual([{ type: 6, request: { itemid: '300' } }]);
  });

  it('resolves a dependent item to its master before creating the task', async () => {
    rpcMock.mockResolvedValueOnce([MASTER]).mockResolvedValueOnce({ taskids: ['1'] });

    await executeNow({ ...ITEM, type: 18, master_itemid: '200' });

    expect(rpcMock.mock.calls[0]?.[0]).toBe('item.get');
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({ itemids: ['200'], webitems: true });
    expect(rpcMock.mock.calls[1]?.[1]).toEqual([{ type: 6, request: { itemid: '200' } }]);
  });

  it('follows a chain of dependent masters', async () => {
    rpcMock
      .mockResolvedValueOnce([{ ...MASTER, type: '18', master_itemid: '100' }])
      .mockResolvedValueOnce([{ ...MASTER, itemid: '100' }])
      .mockResolvedValueOnce({ taskids: ['1'] });

    await executeNow({ ...ITEM, type: 18, master_itemid: '200' });

    expect(rpcMock).toHaveBeenCalledTimes(3);
    expect(rpcMock.mock.calls[2]?.[1]).toEqual([{ type: 6, request: { itemid: '100' } }]);
  });

  it('rejects a master of a push type without creating a task', async () => {
    rpcMock.mockResolvedValueOnce([{ ...MASTER, type: '2' }]);

    await expect(executeNow({ ...ITEM, type: 18, master_itemid: '200' })).rejects.toThrow(
      'wrong item type',
    );
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('rejects an item on a not monitored host', async () => {
    await expect(
      executeNow({ ...ITEM, hosts: [{ hostid: '1', name: 'demo-app', status: 1 }] }),
    ).rejects.toThrow('not monitored');
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
