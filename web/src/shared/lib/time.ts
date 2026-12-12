// SPDX-License-Identifier: AGPL-3.0-only
const AGE_UNITS = [
  { suffix: 'd', seconds: 86_400 },
  { suffix: 'h', seconds: 3_600 },
  { suffix: 'm', seconds: 60 },
  { suffix: 's', seconds: 1 },
] as const;

export function formatDuration(totalSeconds: number): string {
  let remaining = Math.max(0, Math.floor(totalSeconds));
  const parts: string[] = [];

  for (const unit of AGE_UNITS) {
    const value = Math.floor(remaining / unit.seconds);
    if (value > 0) {
      parts.push(`${value}${unit.suffix}`);
      remaining -= value * unit.seconds;
    }
    if (parts.length === 2) {
      break;
    }
  }

  return parts.length > 0 ? parts.join(' ') : '0s';
}

export function formatAge(unixSeconds: number, nowMs: number = Date.now()): string {
  return formatDuration(Math.floor(nowMs / 1000) - unixSeconds);
}

export function formatTimestamp(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  const pad = (value: number): string => String(value).padStart(2, '0');

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}
