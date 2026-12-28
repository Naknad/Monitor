// SPDX-License-Identifier: AGPL-3.0-only
import {
  HOST_AVAILABLE_FALSE,
  HOST_AVAILABLE_TRUE,
  HOST_STATUS_MONITORED,
} from '@/shared/api/zabbix-enums';
import { useI18n } from '@/shared/lib/i18n';
import { Badge } from '@/shared/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { Host } from './api';

// Active-only agents report availability via active_available, not the passive
// interface field; treat the host as available when either check type is up.
function Availability({ available, activeAvailable }: { available: number; activeAvailable: number }) {
  const { t } = useI18n();

  if (available === HOST_AVAILABLE_TRUE || activeAvailable === HOST_AVAILABLE_TRUE) {
    return <Badge variant="success">{t('hosts.available')}</Badge>;
  }
  if (available === HOST_AVAILABLE_FALSE || activeAvailable === HOST_AVAILABLE_FALSE) {
    return <Badge variant="danger">{t('hosts.unavailable')}</Badge>;
  }
  return <Badge>{t('hosts.unknown')}</Badge>;
}

export function HostsTable({ hosts }: { hosts: Host[] }) {
  const { t } = useI18n();

  return (
    <Table>
      <THead>
        <tr>
          <TH>{t('hosts.colName')}</TH>
          <TH>{t('hosts.colGroups')}</TH>
          <TH>{t('hosts.colAvailability')}</TH>
          <TH>{t('hosts.colStatus')}</TH>
          <TH>{t('hosts.colMaintenance')}</TH>
        </tr>
      </THead>
      <TBody>
        {hosts.map((host) => (
          <TR key={host.hostid}>
            <TD>
              <div className="font-medium text-slate-900 dark:text-slate-100">{host.name}</div>
              {host.host !== host.name && (
                <div className="text-xs text-slate-400 dark:text-slate-500">{host.host}</div>
              )}
            </TD>
            <TD>{host.hostgroups.map((group) => group.name).join(', ')}</TD>
            <TD>
              <Availability available={host.available} activeAvailable={host.active_available} />
            </TD>
            <TD>
              {host.status === HOST_STATUS_MONITORED ? (
                <Badge variant="success">{t('hosts.monitored')}</Badge>
              ) : (
                <Badge>{t('hosts.notMonitored')}</Badge>
              )}
            </TD>
            <TD>
              {host.maintenance_status === 1 ? (
                <Badge variant="warning">{t('hosts.inMaintenance')}</Badge>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">{t('common.no')}</span>
              )}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
