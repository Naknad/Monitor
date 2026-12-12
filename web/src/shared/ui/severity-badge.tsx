// SPDX-License-Identifier: AGPL-3.0-only
import { SEVERITY_META, type Severity } from '@/shared/api/severity';

export function SeverityBadge({ severity }: { severity: Severity }) {
  const meta = SEVERITY_META[severity];

  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-slate-900"
      style={{ backgroundColor: meta.color }}
    >
      {meta.label}
    </span>
  );
}
