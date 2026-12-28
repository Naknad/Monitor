// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { ApiError, rpcCall } from '@/shared/api/rpc';
import { ITEM_VALUE_TYPE_FLOAT, ITEM_VALUE_TYPE_UINT64 } from '@/shared/api/zabbix-enums';
import { parseTimePeriod } from '@/shared/lib/time';

const graphItemSchema = z
  .object({
    itemid: z.string(),
    name: z.string(),
    name_resolved: z.string(),
    value_type: z.coerce.number(),
    units: z.string(),
    history: z.string(),
    trends: z.string(),
    hosts: z.array(z.object({ hostid: z.string(), name: z.string() })).default([]),
  })
  .transform(({ name_resolved, ...item }) => ({
    ...item,
    name: name_resolved !== '' ? name_resolved : item.name,
  }));

export type GraphItem = z.infer<typeof graphItemSchema>;

export interface HistoryPoint {
  clock: number;
  value: number;
}

export interface TrendPoint {
  clock: number;
  num: number;
  min: number;
  avg: number;
  max: number;
}

export type GraphData =
  | { source: 'history'; item: GraphItem; points: HistoryPoint[] }
  | { source: 'trends'; item: GraphItem; points: TrendPoint[] };

const historyPointSchema = z.object({
  clock: z.coerce.number(),
  value: z.coerce.number(),
});

const trendPointSchema = z
  .object({
    clock: z.coerce.number(),
    num: z.coerce.number(),
    value_min: z.coerce.number(),
    value_avg: z.coerce.number(),
    value_max: z.coerce.number(),
  })
  .transform(({ value_min, value_avg, value_max, ...point }) => ({
    ...point,
    min: value_min,
    avg: value_avg,
    max: value_max,
  }));

// Beyond this many points the chart cannot resolve individual samples anyway;
// for history the most recent points win (DESC + reverse).
const POINT_LIMIT = 5000;

export function isNumericValueType(valueType: number): boolean {
  return valueType === ITEM_VALUE_TYPE_FLOAT || valueType === ITEM_VALUE_TYPE_UINT64;
}

// Mirrors chart.php: raw history inside its storage window, hourly trends beyond
// it. history.get clamps time_from to the housekeeping window server-side.
export async function fetchGraphData(
  itemid: string,
  timeFrom: number,
  timeTill: number,
): Promise<GraphData> {
  const [item] = z.array(graphItemSchema).parse(
    await rpcCall<unknown>('item.get', {
      output: ['itemid', 'name', 'name_resolved', 'value_type', 'units', 'history', 'trends'],
      selectHosts: ['hostid', 'name'],
      itemids: [itemid],
      webitems: true,
    }),
  );
  if (item === undefined) {
    throw new ApiError(-32500, 'Item not found.');
  }
  if (!isNumericValueType(item.value_type)) {
    throw new ApiError(-32500, 'Only numeric items can be graphed.');
  }

  const historyWindow = parseTimePeriod(item.history);
  const useTrends =
    parseTimePeriod(item.trends) > 0 &&
    (historyWindow === 0 || timeTill - timeFrom > historyWindow);

  if (useTrends) {
    // trend.get accepts no sort parameters; order the hourly rows client-side.
    const rows = z.array(trendPointSchema).parse(
      await rpcCall<unknown>('trend.get', {
        output: ['itemid', 'clock', 'num', 'value_min', 'value_avg', 'value_max'],
        itemids: [itemid],
        time_from: timeFrom,
        time_till: timeTill,
        limit: POINT_LIMIT,
      }),
    );
    return { source: 'trends', item, points: rows.sort((a, b) => a.clock - b.clock) };
  }

  const rows = z.array(historyPointSchema).parse(
    await rpcCall<unknown>('history.get', {
      output: ['itemid', 'clock', 'value'],
      history: item.value_type,
      itemids: [itemid],
      time_from: timeFrom,
      time_till: timeTill,
      sortfield: ['clock'],
      sortorder: 'DESC',
      limit: POINT_LIMIT,
    }),
  );
  return { source: 'history', item, points: rows.reverse() };
}
