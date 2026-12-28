// SPDX-License-Identifier: AGPL-3.0-only
import { useI18n } from '@/shared/lib/i18n';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { HostGroup } from './api';

export function HostGroupsTable({ groups }: { groups: HostGroup[] }) {
  const { t } = useI18n();

  return (
    <Table>
      <THead>
        <tr>
          <TH>{t('hostgroups.colName')}</TH>
          <TH>{t('hostgroups.colHosts')}</TH>
        </tr>
      </THead>
      <TBody>
        {groups.map((group) => (
          <TR key={group.groupid}>
            <TD className="font-medium text-slate-900 dark:text-slate-100">{group.name}</TD>
            <TD>{group.hosts}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
