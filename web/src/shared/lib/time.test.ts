// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { formatAge, formatDuration, formatTimestamp, parseTimePeriod } from './time';

const NOW_MS = new Date(2026, 11, 12, 12, 0, 0).getTime();
const NOW_S = NOW_MS / 1000;

describe('formatAge', () => {
  it('shows the two largest non-zero units', () => {
    expect(formatAge(NOW_S - 90, NOW_MS)).toBe('1m 30s');
    expect(formatAge(NOW_S - (2 * 3600 + 5 * 60), NOW_MS)).toBe('2h 5m');
    expect(formatAge(NOW_S - 3 * 86_400, NOW_MS)).toBe('3d');
  });

  it('clamps future timestamps to zero', () => {
    expect(formatAge(NOW_S + 60, NOW_MS)).toBe('0s');
    expect(formatAge(NOW_S, NOW_MS)).toBe('0s');
  });
});

describe('formatDuration', () => {
  it('shows the two largest non-zero units', () => {
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(2 * 3600 + 5 * 60)).toBe('2h 5m');
    expect(formatDuration(3 * 86_400)).toBe('3d');
  });

  it('clamps negative and zero durations', () => {
    expect(formatDuration(-60)).toBe('0s');
    expect(formatDuration(0)).toBe('0s');
  });
});

describe('formatTimestamp', () => {
  it('renders local time as YYYY-MM-DD HH:mm:ss', () => {
    const unixSeconds = new Date(2026, 0, 15, 9, 5, 3).getTime() / 1000;

    expect(formatTimestamp(unixSeconds)).toBe('2026-01-15 09:05:03');
  });
});

describe('parseTimePeriod', () => {
  it('parses suffixed storage periods', () => {
    expect(parseTimePeriod('31d')).toBe(2_678_400);
    expect(parseTimePeriod('365d')).toBe(31_536_000);
    expect(parseTimePeriod('1w')).toBe(604_800);
    expect(parseTimePeriod('12h')).toBe(43_200);
  });

  it('sums multi-segment periods and treats bare numbers as seconds', () => {
    expect(parseTimePeriod('1h30m')).toBe(5_400);
    expect(parseTimePeriod('90')).toBe(90);
  });

  it('returns zero for disabled storage', () => {
    expect(parseTimePeriod('0')).toBe(0);
  });
});
