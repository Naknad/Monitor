// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { cn } from '@/shared/lib/cn';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import {
  EMPTY_SUBFILTER,
  isSubfilterSet,
  type SubfilterOption,
  type SubfilterOptions,
  type SubfilterSelection,
  type TagValue,
} from './subfilters';

const VISIBLE_OPTIONS = 10;

function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

function toggleTag(values: TagValue[], value: TagValue): TagValue[] {
  const matches = (entry: TagValue): boolean =>
    entry.tag === value.tag && entry.value === value.value;
  return values.some(matches) ? values.filter((entry) => !matches(entry)) : [...values, value];
}

function Chip({
  label,
  count,
  selected,
  onClick,
}: {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${label} (${count})`}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        selected
          ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
      )}
    >
      {label}
      <span
        className={cn(
          'text-xs',
          selected ? 'text-sky-700 dark:text-sky-300' : 'text-slate-400 dark:text-slate-500',
        )}
      >
        {count}
      </span>
    </button>
  );
}

interface OptionGroupProps<T extends SubfilterOption> {
  title: string;
  options: T[];
  expanded: boolean;
  onExpand: () => void;
  onToggle: (option: T) => void;
}

function OptionGroup<T extends SubfilterOption>({
  title,
  options,
  expanded,
  onExpand,
  onToggle,
}: OptionGroupProps<T>) {
  const { t } = useI18n();

  if (options.length === 0) {
    return null;
  }

  const visible = expanded
    ? options
    : [
        ...options.slice(0, VISIBLE_OPTIONS),
        ...options.slice(VISIBLE_OPTIONS).filter((o) => o.selected),
      ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title}
      </span>
      {visible.map((option, index) => (
        <Chip
          key={`${option.label}-${index}`}
          label={option.label}
          count={option.count}
          selected={option.selected}
          onClick={() => onToggle(option)}
        />
      ))}
      {options.length > VISIBLE_OPTIONS && (
        <Button variant="ghost" size="sm" onClick={onExpand}>
          {expanded ? t('common.collapse') : t('common.showAll', { count: options.length })}
        </Button>
      )}
    </div>
  );
}

interface SubfiltersPanelProps {
  options: SubfilterOptions;
  selection: SubfilterSelection;
  showStates: boolean;
  onChange: (next: SubfilterSelection) => void;
}

export function SubfiltersPanel({
  options,
  selection,
  showStates,
  onChange,
}: SubfiltersPanelProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  function toggleExpanded(key: string): void {
    setExpanded((current) => ({ ...current, [key]: !current[key] }));
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      {isSubfilterSet(selection) && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_SUBFILTER)}>
            {t('latest.resetSubfilters')}
          </Button>
        </div>
      )}
      <OptionGroup
        title={t('latest.subHosts')}
        options={options.hosts}
        expanded={expanded.hosts ?? false}
        onExpand={() => toggleExpanded('hosts')}
        onToggle={(option) =>
          onChange({ ...selection, hostids: toggleValue(selection.hostids, option.hostid) })
        }
      />
      <OptionGroup
        title={t('latest.subTagNames')}
        options={options.tagnames}
        expanded={expanded.tagnames ?? false}
        onExpand={() => toggleExpanded('tagnames')}
        onToggle={(option) =>
          onChange({ ...selection, tagnames: toggleValue(selection.tagnames, option.tag) })
        }
      />
      <OptionGroup
        title={t('latest.subTags')}
        options={options.tags}
        expanded={expanded.tags ?? false}
        onExpand={() => toggleExpanded('tags')}
        onToggle={(option) =>
          onChange({
            ...selection,
            tags: toggleTag(selection.tags, { tag: option.tag, value: option.value }),
          })
        }
      />
      {showStates && (
        <OptionGroup
          title={t('latest.subState')}
          options={options.states}
          expanded={expanded.states ?? false}
          onExpand={() => toggleExpanded('states')}
          onToggle={(option) =>
            onChange({ ...selection, states: toggleValue(selection.states, option.state) })
          }
        />
      )}
    </div>
  );
}
