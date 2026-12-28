// SPDX-License-Identifier: AGPL-3.0-only
import type { MessageKey } from '@/shared/lib/i18n';
import {
  Activity,
  Bell,
  FileStack,
  FolderTree,
  Gauge,
  Info,
  KeyRound,
  LayoutDashboard,
  ListOrdered,
  Map,
  Network,
  Radar,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Terminal,
  TriangleAlert,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from '@/shared/ui/icons';

export interface NavItem {
  labelKey: MessageKey;
  icon: LucideIcon;
  to?: '/problems' | '/hosts' | '/latest-data' | '/host-groups';
}

export interface NavSection {
  labelKey: MessageKey;
  items: NavItem[];
}

// Mirrors the Zabbix 8.0 menu. Items without `to` are parity placeholders:
// they activate as their SPA routes land.
export const NAV_SECTIONS: NavSection[] = [
  {
    labelKey: 'nav.monitoring',
    items: [
      { labelKey: 'nav.dashboards', icon: LayoutDashboard },
      { labelKey: 'nav.problems', icon: TriangleAlert, to: '/problems' },
      { labelKey: 'nav.hosts', icon: Server, to: '/hosts' },
      { labelKey: 'nav.latestData', icon: Activity, to: '/latest-data' },
      { labelKey: 'nav.maps', icon: Map },
    ],
  },
  {
    labelKey: 'nav.services',
    items: [
      { labelKey: 'nav.services', icon: Network },
      { labelKey: 'nav.sla', icon: Gauge },
    ],
  },
  {
    labelKey: 'nav.dataCollection',
    items: [
      { labelKey: 'nav.hostGroups', icon: FolderTree, to: '/host-groups' },
      { labelKey: 'nav.templates', icon: FileStack },
      { labelKey: 'nav.maintenance', icon: Wrench },
      { labelKey: 'nav.discovery', icon: Radar },
    ],
  },
  {
    labelKey: 'nav.alerts',
    items: [
      { labelKey: 'nav.actions', icon: Zap },
      { labelKey: 'nav.mediaTypes', icon: Bell },
      { labelKey: 'nav.scripts', icon: Terminal },
    ],
  },
  {
    labelKey: 'nav.users',
    items: [
      { labelKey: 'nav.users', icon: Users },
      { labelKey: 'nav.apiTokens', icon: KeyRound },
      { labelKey: 'nav.authentication', icon: ShieldCheck },
    ],
  },
  {
    labelKey: 'nav.reports',
    items: [
      { labelKey: 'nav.systemInfo', icon: Info },
      { labelKey: 'nav.audit', icon: ScrollText },
    ],
  },
  {
    labelKey: 'nav.administration',
    items: [
      { labelKey: 'nav.general', icon: Settings },
      { labelKey: 'nav.queue', icon: ListOrdered },
    ],
  },
];
