// SPDX-License-Identifier: AGPL-3.0-only
import {
  Activity,
  Bell,
  FileStack,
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
  label: string;
  icon: LucideIcon;
  to?: '/problems' | '/hosts' | '/latest-data';
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

// Mirrors the Zabbix 8.0 menu (ui/include/menu.inc.php). Items without `to`
// are parity placeholders: they activate as their SPA routes land.
export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Monitoring',
    items: [
      { label: 'Dashboards', icon: LayoutDashboard },
      { label: 'Problems', icon: TriangleAlert, to: '/problems' },
      { label: 'Hosts', icon: Server, to: '/hosts' },
      { label: 'Latest data', icon: Activity, to: '/latest-data' },
      { label: 'Maps', icon: Map },
    ],
  },
  {
    label: 'Services',
    items: [
      { label: 'Services', icon: Network },
      { label: 'SLA', icon: Gauge },
    ],
  },
  {
    label: 'Data collection',
    items: [
      { label: 'Templates', icon: FileStack },
      { label: 'Maintenance', icon: Wrench },
      { label: 'Discovery', icon: Radar },
    ],
  },
  {
    label: 'Alerts',
    items: [
      { label: 'Actions', icon: Zap },
      { label: 'Media types', icon: Bell },
      { label: 'Scripts', icon: Terminal },
    ],
  },
  {
    label: 'Users',
    items: [
      { label: 'Users', icon: Users },
      { label: 'API tokens', icon: KeyRound },
      { label: 'Authentication', icon: ShieldCheck },
    ],
  },
  {
    label: 'Reports',
    items: [
      { label: 'System information', icon: Info },
      { label: 'Audit log', icon: ScrollText },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'General', icon: Settings },
      { label: 'Queue', icon: ListOrdered },
    ],
  },
];
