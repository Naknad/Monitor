// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { useI18n, type Translate } from '@/shared/lib/i18n';
import { themeMeta, type ThemeId } from '@/shared/lib/theme';
import type { GraphData } from './api';

const HEIGHT = 320;

// Theme palettes are hex, so canvas fills can derive alpha from the accent.
// jsdom resolves no CSS variables; the fallbacks keep tests on the default look.
function cssColor(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value !== '' ? value : fallback;
}

function withAlpha(hex: string, alpha: number): string {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function alignedData(data: GraphData): uPlot.AlignedData {
  const clocks = data.points.map((point) => point.clock);
  if (data.source === 'history') {
    return [clocks, data.points.map((point) => point.value)];
  }
  return [
    clocks,
    data.points.map((point) => point.avg),
    data.points.map((point) => point.min),
    data.points.map((point) => point.max),
  ];
}

function buildOptions(theme: ThemeId, data: GraphData, width: number, t: Translate): uPlot.Options {
  const dark = themeMeta(theme).kind === 'dark';
  const line = cssColor('--color-sky-500', dark ? '#38bdf8' : '#0284c7');
  const grid = cssColor(
    dark ? '--color-slate-700' : '--color-slate-200',
    dark ? '#334155' : '#e2e8f0',
  );
  const text = cssColor('--color-slate-500', dark ? '#94a3b8' : '#64748b');
  const units = data.item.units.startsWith('!') ? data.item.units.slice(1) : data.item.units;

  const series: uPlot.Series[] = [
    {},
    {
      label: data.source === 'history' ? t('graphs.value') : t('graphs.avg'),
      stroke: line,
      fill: withAlpha(line, 0.12),
      width: 2,
      spanGaps: true,
      points: { show: false },
    },
  ];
  const bands: uPlot.Band[] = [];

  if (data.source === 'trends') {
    series.push(
      { label: t('graphs.min'), stroke: 'transparent', width: 0, points: { show: false } },
      { label: t('graphs.max'), stroke: 'transparent', width: 0, points: { show: false } },
    );
    bands.push({ series: [2, 3], dir: -1, fill: withAlpha(line, 0.15) });
  }

  return {
    width,
    height: HEIGHT,
    scales: { x: { time: true }, y: { auto: true } },
    series,
    bands,
    axes: [
      { stroke: text, grid: { stroke: grid } },
      { label: units, stroke: text, grid: { stroke: grid } },
    ],
    legend: { show: true, live: true },
    cursor: { drag: { x: true, y: false } },
  };
}

export function GraphChart({ data, theme }: { data: GraphData; theme: ThemeId }) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return;
    }

    const chart = new uPlot(
      buildOptions(theme, data, container.clientWidth, t),
      alignedData(data),
      container,
    );
    const observer = new ResizeObserver(() => {
      chart.setSize({ width: container.clientWidth, height: HEIGHT });
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      chart.destroy();
    };
  }, [theme, data, t]);

  return <div ref={containerRef} className="w-full" />;
}
