// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { Activity } from '@/shared/ui/icons';
import { cn } from '@/shared/lib/cn';
import { useI18n } from '@/shared/lib/i18n';
import { NAV_SECTIONS } from './nav';

const ITEM_CLASS =
  'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0';

export function Sidebar() {
  const { t } = useI18n();

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-slate-900 text-slate-300">
      <div className="flex h-14 items-center gap-2 px-4 text-lg font-semibold text-white">
        <Activity className="size-5 text-sky-400" aria-hidden />
        Monitor
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4" aria-label={t('nav.mainAria')}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.labelKey} className="mt-4 first:mt-2">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t(section.labelKey)}
            </div>
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.labelKey}>
                  {item.to !== undefined ? (
                    <Link
                      to={item.to}
                      className={cn(ITEM_CLASS, 'hover:bg-slate-800 hover:text-white')}
                      activeProps={{ className: 'bg-slate-800 text-white' }}
                    >
                      <item.icon aria-hidden />
                      {t(item.labelKey)}
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className={cn(ITEM_CLASS, 'cursor-default opacity-40')}
                      title={t('nav.notImplemented')}
                    >
                      <item.icon aria-hidden />
                      {t(item.labelKey)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
