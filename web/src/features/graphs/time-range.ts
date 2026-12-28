// SPDX-License-Identifier: AGPL-3.0-only
import type { MessageKey } from '@/shared/lib/i18n';

export interface TimeRangePreset {
  id: string;
  labelKey: MessageKey;
  seconds: number;
}

const HOUR: TimeRangePreset = { id: '1h', labelKey: 'preset.1h', seconds: 3_600 };

export const TIME_RANGE_PRESETS: TimeRangePreset[] = [
  HOUR,
  { id: '3h', labelKey: 'preset.3h', seconds: 10_800 },
  { id: '6h', labelKey: 'preset.6h', seconds: 21_600 },
  { id: '12h', labelKey: 'preset.12h', seconds: 43_200 },
  { id: '1d', labelKey: 'preset.1d', seconds: 86_400 },
  { id: '2d', labelKey: 'preset.2d', seconds: 172_800 },
  { id: '7d', labelKey: 'preset.7d', seconds: 604_800 },
  { id: '14d', labelKey: 'preset.14d', seconds: 1_209_600 },
  { id: '30d', labelKey: 'preset.30d', seconds: 2_592_000 },
];

export const DEFAULT_PRESET_ID = HOUR.id;

export function presetById(id: string): TimeRangePreset {
  return TIME_RANGE_PRESETS.find((preset) => preset.id === id) ?? HOUR;
}
