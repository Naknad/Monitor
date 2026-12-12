// SPDX-License-Identifier: AGPL-3.0-only
import {
  HOST_AVAILABLE_FALSE,
  HOST_AVAILABLE_TRUE,
  HOST_STATUS_MONITORED,
} from '@/shared/api/zabbix-enums';
import { Badge } from '@/shared/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/shared/ui/table';
import type { Host } from './api';

function Availability({ value }: { value: number }) {
  if (value === HOST_AVAILABLE_TRUE) {
    return <Badge variant="success">Available</Badge>;
  }
  if (value === HOST_AVAILABLE_FALSE) {
    return <Badge variant="danger">Unavailable</Badge>;
  }
  return <Badge>Unknown</Badge>;
}

export function HostsTable({ hosts }: { hosts: Host[] }) {
  return (
    <Table>
      <THead>
        <tr>
          <TH>Name</TH>
          <TH>Groups</TH>
          <TH>Availability</TH>
          <TH>Status</TH>
          <TH>Maintenance</TH>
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
            <TD>{host.groups.map((group) => group.name).join(', ')}</TD>
            <TD>
              <Availability value={host.available} />
            </TD>
            <TD>
              {host.status === HOST_STATUS_MONITORED ? (
                <Badge variant="success">Monitored</Badge>
              ) : (
                <Badge>Not monitored</Badge>
              )}
            </TD>
            <TD>
              {host.maintenance_status === 1 ? (
                <Badge variant="warning">In maintenance</Badge>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">No</span>
              )}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
