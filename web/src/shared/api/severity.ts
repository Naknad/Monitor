// SPDX-License-Identifier: AGPL-3.0-only
export const SEVERITIES = [0, 1, 2, 3, 4, 5] as const;

export type Severity = (typeof SEVERITIES)[number];

export interface SeverityMeta {
  label: string;
  color: string;
}

// Palette matches the Zabbix frontend so severity reads identically across both UIs.
export const SEVERITY_META: Record<Severity, SeverityMeta> = {
  0: { label: 'Not classified', color: '#97AAB3' },
  1: { label: 'Information', color: '#7499FF' },
  2: { label: 'Warning', color: '#FFC859' },
  3: { label: 'Average', color: '#FFA059' },
  4: { label: 'High', color: '#E97659' },
  5: { label: 'Disaster', color: '#E45959' },
};

export function severityLabel(value: number): string {
  return (SEVERITIES as readonly number[]).includes(value)
    ? SEVERITY_META[value as Severity].label
    : String(value);
}
