// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { useI18n, type Translate } from '@/shared/lib/i18n';
import type { Theme } from '@/shared/lib/theme';
import type { GraphData } from './api';

const HEIGHT = 320;

const COLORS = {
  light: {
    line: '#0284c7',
    fill: 'rgba(2, 132, 199, 0.12)',
    band: 'rgba(2, 132, 199, 0.15)',
    grid: '#e2e8f0',
    text: '#64748b',
  },
  dark: {
    line: '#38bdf8',
    fill: 'rgba(56, 189, 248, 0.12)',
    band: 'rgba(56, 189, 248, 0.15)',
    grid: '#334155',
    text: '#94a3b8',
  },
} as const;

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

function buildOptions(theme: Theme, data: GraphData, width: number, t: Translate): uPlot.Options {
  const colors = COLORS[theme];
  const units = data.item.units.startsWith('!') ? data.item.units.slice(1) : data.item.units;

  const series: uPlot.Series[] = [
    {},
    {
      label: data.source === 'history' ? t('graphs.value') : t('graphs.avg'),
      stroke: colors.line,
      fill: colors.fill,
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
    bands.push({ series: [2, 3], dir: -1, fill: colors.band });
  }

  return {
    width,
    height: HEIGHT,
    scales: { x: { time: true }, y: { auto: true } },
    series,
    bands,
    axes: [
      { stroke: colors.text, grid: { stroke: colors.grid } },
      { label: units, stroke: colors.text, grid: { stroke: colors.grid } },
    ],
    legend: { show: true, live: true },
    cursor: { drag: { x: true, y: false } },
  };
}

export function GraphChart({ data, theme }: { data: GraphData; theme: Theme }) {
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
