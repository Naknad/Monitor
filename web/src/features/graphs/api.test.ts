// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rpcCall } from '@/shared/api/rpc';
import { fetchGraphData } from './api';

vi.mock('@/shared/api/rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/rpc')>()),
  rpcCall: vi.fn(),
}));

const rpcMock = vi.mocked(rpcCall);

const RAW_ITEM = {
  itemid: '300',
  name: 'CPU load',
  name_resolved: 'CPU load',
  value_type: '0',
  units: '',
  history: '7d',
  trends: '365d',
  hosts: [{ hostid: '1', name: 'demo-app' }],
};

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchGraphData', () => {
  it('reads raw history inside the storage window and sorts points ascending', async () => {
    rpcMock.mockResolvedValueOnce([RAW_ITEM]).mockResolvedValueOnce([
      { itemid: '300', clock: '2000', value: '2.5' },
      { itemid: '300', clock: '1000', value: '1.5' },
    ]);

    const data = await fetchGraphData('300', 1000, 2000);

    expect(rpcMock.mock.calls[1]?.[0]).toBe('history.get');
    expect(rpcMock.mock.calls[1]?.[1]).toMatchObject({
      history: 0,
      itemids: ['300'],
      time_from: 1000,
      time_till: 2000,
      sortfield: ['clock'],
      sortorder: 'DESC',
    });
    expect(data.source).toBe('history');
    if (data.source === 'history') {
      expect(data.points).toEqual([
        { clock: 1000, value: 1.5 },
        { clock: 2000, value: 2.5 },
      ]);
    }
  });

  it('switches to hourly trends beyond the history window and sorts them client-side', async () => {
    rpcMock.mockResolvedValueOnce([RAW_ITEM]).mockResolvedValueOnce([
      {
        itemid: '300',
        clock: '7200',
        num: '60',
        value_min: '2',
        value_avg: '3',
        value_max: '4',
      },
      {
        itemid: '300',
        clock: '3600',
        num: '60',
        value_min: '1',
        value_avg: '2',
        value_max: '3',
      },
    ]);

    const data = await fetchGraphData('300', 0, 8 * 86_400);

    expect(rpcMock.mock.calls[1]?.[0]).toBe('trend.get');
    // trend.get rejects sortfield/sortorder (CTrend::validateGet).
    expect(rpcMock.mock.calls[1]?.[1]).not.toHaveProperty('sortfield');
    expect(rpcMock.mock.calls[1]?.[1]).not.toHaveProperty('sortorder');
    expect(data.source).toBe('trends');
    if (data.source === 'trends') {
      expect(data.points).toEqual([
        { clock: 3600, num: 60, min: 1, avg: 2, max: 3 },
        { clock: 7200, num: 60, min: 2, avg: 3, max: 4 },
      ]);
    }
  });

  it('stays on history when trends storage is disabled', async () => {
    rpcMock.mockResolvedValueOnce([{ ...RAW_ITEM, trends: '0' }]).mockResolvedValueOnce([]);

    const data = await fetchGraphData('300', 0, 30 * 86_400);

    expect(rpcMock.mock.calls[1]?.[0]).toBe('history.get');
    expect(data.source).toBe('history');
  });

  it('uses trends when history storage is disabled', async () => {
    rpcMock.mockResolvedValueOnce([{ ...RAW_ITEM, history: '0' }]).mockResolvedValueOnce([]);

    const data = await fetchGraphData('300', 0, 3600);

    expect(rpcMock.mock.calls[1]?.[0]).toBe('trend.get');
    expect(data.source).toBe('trends');
  });

  it('rejects non-numeric items', async () => {
    rpcMock.mockResolvedValueOnce([{ ...RAW_ITEM, value_type: '1' }]);

    await expect(fetchGraphData('300', 0, 3600)).rejects.toThrow('Only numeric items');
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('rejects missing items', async () => {
    rpcMock.mockResolvedValueOnce([]);

    await expect(fetchGraphData('300', 0, 3600)).rejects.toThrow('Item not found');
  });
});
