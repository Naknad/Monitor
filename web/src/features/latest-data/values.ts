// SPDX-License-Identifier: AGPL-3.0-only
import {
  ITEM_TYPE_DEPENDENT,
  ITEM_TYPE_SNMPTRAP,
  ITEM_TYPE_TRAPPER,
  ITEM_TYPE_ZABBIX_ACTIVE,
  ITEM_VALUE_TYPE_BINARY,
  ITEM_VALUE_TYPE_FLOAT,
  ITEM_VALUE_TYPE_UINT64,
  VALUEMAP_MAPPING_TYPE_DEFAULT,
  VALUEMAP_MAPPING_TYPE_EQUAL,
  VALUEMAP_MAPPING_TYPE_GREATER_EQUAL,
  VALUEMAP_MAPPING_TYPE_IN_RANGE,
  VALUEMAP_MAPPING_TYPE_LESS_EQUAL,
} from '@/shared/api/zabbix-enums';
import { formatDuration, formatTimestamp } from '@/shared/lib/time';
import type { LatestItem } from './api';

type ValueMapMapping = LatestItem['mappings'][number];

export function isNumeric(item: LatestItem): boolean {
  return item.value_type === ITEM_VALUE_TYPE_FLOAT || item.value_type === ITEM_VALUE_TYPE_UINT64;
}

function inRange(value: number, range: string): boolean {
  const match = /^(-?[\d.]+)(?:-(-?[\d.]+))?$/.exec(range);
  if (match === null) {
    return false;
  }
  const lower = Number(match[1]);
  return match[2] === undefined ? value === lower : value >= lower && value <= Number(match[2]);
}

// Mirrors CValueMapHelper::matchMapping; REGEXP mappings are not evaluated.
function matchMapping(item: LatestItem, mapping: ValueMapMapping): boolean {
  const numeric = isNumeric(item);
  const value = Number(item.lastvalue);

  switch (mapping.type) {
    case VALUEMAP_MAPPING_TYPE_EQUAL:
      return numeric ? value === Number(mapping.value) : item.lastvalue === mapping.value;
    case VALUEMAP_MAPPING_TYPE_GREATER_EQUAL:
      return numeric && value >= Number(mapping.value);
    case VALUEMAP_MAPPING_TYPE_LESS_EQUAL:
      return numeric && value <= Number(mapping.value);
    case VALUEMAP_MAPPING_TYPE_IN_RANGE:
      return numeric && mapping.value.split(',').some((range) => inRange(value, range.trim()));
    default:
      return false;
  }
}

// Mirrors CValueMapHelper::getMappedValue: first match wins, DEFAULT is a fallback.
function mappedValue(item: LatestItem): string | null {
  let fallback: string | null = null;

  for (const mapping of item.mappings) {
    if (mapping.type === VALUEMAP_MAPPING_TYPE_DEFAULT) {
      fallback = mapping.newvalue;
    } else if (matchMapping(item, mapping)) {
      return mapping.newvalue;
    }
  }

  return fallback;
}

function withUnits(value: string, units: string): string {
  if (units === 'unixtime') {
    return formatTimestamp(Number(value));
  }
  if (units === 'uptime') {
    return formatDuration(Number(value));
  }
  // A leading '!' only disables unit scaling, which is not applied here.
  const suffix = units.startsWith('!') ? units.slice(1) : units;
  return suffix !== '' ? `${value} ${suffix}` : value;
}

export function formatItemValue(item: LatestItem, binaryLabel = 'Binary value'): string {
  if (item.lastclock === 0) {
    return '';
  }
  if (item.value_type === ITEM_VALUE_TYPE_BINARY) {
    return binaryLabel;
  }

  const mapped = mappedValue(item);

  if (isNumeric(item)) {
    const raw = withUnits(item.lastvalue, item.units);
    return mapped !== null ? `${mapped} (${raw})` : raw;
  }

  return mapped !== null ? `${mapped} (${item.lastvalue})` : item.lastvalue;
}

// item.get collapses a missing previous value to '0' for numeric items, so a
// zero prevvalue is indistinguishable from a real zero and must not yield a change.
export function formatChange(item: LatestItem): string {
  if (!isNumeric(item) || item.lastclock === 0 || item.prevvalue === '' || item.prevvalue === '0') {
    return '';
  }

  const value = Number((Number(item.lastvalue) - Number(item.prevvalue)).toPrecision(12));
  if (value === 0) {
    return '';
  }

  const units = item.units === 'unixtime' ? 'uptime' : item.units;
  return `${value > 0 ? '+' : ''}${withUnits(String(value), units)}`;
}

const PUSH_TYPES = new Set([ITEM_TYPE_TRAPPER, ITEM_TYPE_SNMPTRAP, ITEM_TYPE_DEPENDENT]);

export function formatInterval(item: LatestItem): string {
  if (PUSH_TYPES.has(item.type)) {
    return '—';
  }
  if (item.type === ITEM_TYPE_ZABBIX_ACTIVE && item.key_.startsWith('mqtt.get')) {
    return '—';
  }
  return item.delay;
}

export function formatStoragePeriod(period: string): string {
  return period === '0' ? '—' : period;
}
