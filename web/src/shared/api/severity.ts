// SPDX-License-Identifier: AGPL-3.0-only
import type { MessageKey } from '@/shared/lib/i18n';

export const SEVERITIES = [0, 1, 2, 3, 4, 5] as const;

export type Severity = (typeof SEVERITIES)[number];

// Palette matches the Zabbix frontend so severity reads identically across both UIs.
export const SEVERITY_COLORS: Record<Severity, string> = {
  0: '#97AAB3',
  1: '#7499FF',
  2: '#FFC859',
  3: '#FFA059',
  4: '#E97659',
  5: '#E45959',
};

export const SEVERITY_MESSAGE_KEYS: Record<Severity, MessageKey> = {
  0: 'severity.0',
  1: 'severity.1',
  2: 'severity.2',
  3: 'severity.3',
  4: 'severity.4',
  5: 'severity.5',
};

export function severityMessageKey(value: number): MessageKey | null {
  return (SEVERITIES as readonly number[]).includes(value)
    ? SEVERITY_MESSAGE_KEYS[value as Severity]
    : null;
}
