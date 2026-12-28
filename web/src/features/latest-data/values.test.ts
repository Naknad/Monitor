// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  ITEM_TYPE_DEPENDENT,
  ITEM_TYPE_TRAPPER,
  ITEM_TYPE_ZABBIX_ACTIVE,
  ITEM_VALUE_TYPE_BINARY,
  ITEM_VALUE_TYPE_STR,
  ITEM_VALUE_TYPE_UINT64,
  VALUEMAP_MAPPING_TYPE_DEFAULT,
  VALUEMAP_MAPPING_TYPE_EQUAL,
  VALUEMAP_MAPPING_TYPE_GREATER_EQUAL,
  VALUEMAP_MAPPING_TYPE_IN_RANGE,
} from '@/shared/api/zabbix-enums';
import type { LatestItem } from './api';
import { formatChange, formatInterval, formatItemValue, formatStoragePeriod } from './values';

function makeItem(overrides: Partial<LatestItem> = {}): LatestItem {
  return {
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
    tags: [],
    mappings: [],
    ...overrides,
  };
}

describe('formatItemValue', () => {
  it('returns empty for items without data', () => {
    expect(formatItemValue(makeItem({ lastclock: 0 }))).toBe('');
  });

  it('appends units to numeric values', () => {
    expect(formatItemValue(makeItem({ lastvalue: '1.5', units: '%' }))).toBe('1.5 %');
    expect(formatItemValue(makeItem({ lastvalue: '42', units: '!B' }))).toBe('42 B');
  });

  it('renders unixtime and uptime units as time', () => {
    const unixtime = new Date(2026, 0, 15, 9, 5, 3).getTime() / 1000;
    expect(formatItemValue(makeItem({ lastvalue: String(unixtime), units: 'unixtime' }))).toBe(
      '2026-01-15 09:05:03',
    );
    expect(formatItemValue(makeItem({ lastvalue: '3661', units: 'uptime' }))).toBe('1h 1m');
  });

  it('labels binary values instead of showing base64', () => {
    expect(
      formatItemValue(makeItem({ value_type: ITEM_VALUE_TYPE_BINARY, lastvalue: 'AA==' })),
    ).toBe('Binary value');
  });

  it('applies value maps with the raw value in parentheses', () => {
    const item = makeItem({
      value_type: ITEM_VALUE_TYPE_UINT64,
      lastvalue: '1',
      mappings: [
        { type: VALUEMAP_MAPPING_TYPE_EQUAL, value: '0', newvalue: 'Down' },
        { type: VALUEMAP_MAPPING_TYPE_EQUAL, value: '1', newvalue: 'Up' },
      ],
    });

    expect(formatItemValue(item)).toBe('Up (1)');
  });

  it('uses the default mapping as a fallback', () => {
    const item = makeItem({
      lastvalue: '7',
      mappings: [
        { type: VALUEMAP_MAPPING_TYPE_EQUAL, value: '0', newvalue: 'Down' },
        { type: VALUEMAP_MAPPING_TYPE_DEFAULT, value: '', newvalue: 'Unknown' },
      ],
    });

    expect(formatItemValue(item)).toBe('Unknown (7)');
  });

  it('matches range and greater-equal mappings for numeric items', () => {
    const item = makeItem({
      lastvalue: '5',
      mappings: [
        { type: VALUEMAP_MAPPING_TYPE_IN_RANGE, value: '1-3,10-20', newvalue: 'Low' },
        { type: VALUEMAP_MAPPING_TYPE_GREATER_EQUAL, value: '4', newvalue: 'High' },
      ],
    });

    expect(formatItemValue(item)).toBe('High (5)');
  });

  it('maps string values by exact match', () => {
    const item = makeItem({
      value_type: ITEM_VALUE_TYPE_STR,
      lastvalue: 'running',
      mappings: [{ type: VALUEMAP_MAPPING_TYPE_EQUAL, value: 'running', newvalue: 'Running' }],
    });

    expect(formatItemValue(item)).toBe('Running (running)');
  });
});

describe('formatChange', () => {
  it('shows signed numeric deltas with units', () => {
    expect(formatChange(makeItem({ lastvalue: '1.5', prevvalue: '1.0', units: '%' }))).toBe(
      '+0.5 %',
    );
    expect(formatChange(makeItem({ lastvalue: '1', prevvalue: '3' }))).toBe('-2');
  });

  it('returns empty for zero delta, missing data or non-numeric items', () => {
    expect(formatChange(makeItem({ lastvalue: '2', prevvalue: '2' }))).toBe('');
    expect(formatChange(makeItem({ lastclock: 0 }))).toBe('');
    expect(formatChange(makeItem({ value_type: ITEM_VALUE_TYPE_STR }))).toBe('');
  });

  it('skips a zero prevvalue because the API cannot distinguish it from missing', () => {
    expect(formatChange(makeItem({ lastvalue: '5', prevvalue: '0' }))).toBe('');
  });

  it('renders unixtime deltas as uptime', () => {
    expect(
      formatChange(makeItem({ lastvalue: '7200', prevvalue: '3600', units: 'unixtime' })),
    ).toBe('+1h');
  });
});

describe('formatInterval', () => {
  it('shows the delay for polled items', () => {
    expect(formatInterval(makeItem({ delay: '30s' }))).toBe('30s');
  });

  it('hides the delay for push-based items', () => {
    expect(formatInterval(makeItem({ type: ITEM_TYPE_TRAPPER }))).toBe('—');
    expect(formatInterval(makeItem({ type: ITEM_TYPE_DEPENDENT }))).toBe('—');
    expect(
      formatInterval(makeItem({ type: ITEM_TYPE_ZABBIX_ACTIVE, key_: 'mqtt.get[broker]' })),
    ).toBe('—');
  });
});

describe('formatStoragePeriod', () => {
  it('hides zero storage periods', () => {
    expect(formatStoragePeriod('0')).toBe('—');
    expect(formatStoragePeriod('90d')).toBe('90d');
  });
});
