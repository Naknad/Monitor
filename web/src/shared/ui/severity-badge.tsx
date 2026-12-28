// SPDX-License-Identifier: AGPL-3.0-only
import { SEVERITY_COLORS, SEVERITY_MESSAGE_KEYS, type Severity } from '@/shared/api/severity';
import { useI18n } from '@/shared/lib/i18n';

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useI18n();

  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-slate-900"
      style={{ backgroundColor: SEVERITY_COLORS[severity] }}
    >
      {t(SEVERITY_MESSAGE_KEYS[severity])}
    </span>
  );
}
